import json
import math
import sys
from pathlib import Path

import chemicals
from chemicals import elements as chemical_elements
from chemicals.identifiers import pubchem_db
from chemicals.reaction import Hfg
from mendeleev import element
from rdkit import Chem, RDLogger

RDLogger.DisableLog("rdApp.*")
OUT = Path(sys.argv[1])
MOST_ATOMS = 36
EVERY_NAME_UP_TO = 3
EXTRA_NAMES = json.loads((Path(__file__).parent / "extra-names.json").read_text())
TRUSTED_HEATS = ("ATCT_G", "CRC", "JANAF", "WEBBOOK", "TRC")
KNOWN_FACTS = {
    "melts": (chemicals.Tm, ("CRC_ORG", "CRC_INORG", "WEBBOOK", "COMMON_CHEMISTRY")),
    "boils": (chemicals.Tb, ("CRC_ORG", "CRC_INORG", "WEBBOOK", "COMMON_CHEMISTRY")),
    "ignites": (chemicals.T_autoignition, ("IEC", "NFPA")),
    "burnsFrom": (chemicals.LFL, ("IEC", "NFPA")),
    "warming": (chemicals.GWP, None),
}


def rounded(value, digits=3):
    return None if value is None or math.isnan(value) else round(float(value), digits)


def element_row(number):
    entry = element(number)
    outer = [(shell[0], shell[1], count) for shell, count in entry.ec.conf.items()]
    return {
        "number": number,
        "symbol": entry.symbol,
        "name": entry.name.replace("Aluminum", "Aluminium"),
        "mass": rounded(entry.mass, 4),
        "group": entry.group_id,
        "period": entry.period,
        "block": entry.block,
        "shells": outer,
        "ionization": rounded(entry.ionenergies.get(1)),
        "affinity": rounded(entry.electron_affinity),
        "allen": rounded(entry.en_allen),
        "pauling": rounded(entry.en_pauling),
        "radii": [rounded(r and r / 100) for r in (entry.covalent_radius_pyykko, entry.covalent_radius_pyykko_double, entry.covalent_radius_pyykko_triple)],
        "charges": list(entry.oxistates or []),
        "gasHeat": rounded(entry.heat_of_formation),
        "melts": rounded(entry.melting_point, 1),
        "boils": rounded(entry.boiling_point, 1),
        "crust": rounded(entry.abundance_crust, 9),
        "found": entry.discovery_year,
    }


def joined_salt(molecule):
    charged = [a for a in molecule.GetAtoms() if a.GetFormalCharge()]
    positive = [a for a in charged if a.GetFormalCharge() > 0 and a.GetDegree() == 0]
    negative = [a for a in charged if a.GetFormalCharge() < 0]
    hub, spokes = (positive, negative) if len(positive) == 1 else (negative, positive)
    owed = sum(abs(spoke.GetFormalCharge()) for spoke in spokes)
    if len(hub) != 1 or not positive or abs(hub[0].GetFormalCharge()) != owed:
        return None
    joined = Chem.RWMol(molecule)
    for spoke in spokes:
        order = abs(spoke.GetFormalCharge())
        if order > 3:
            return None
        joined.AddBond(hub[0].GetIdx(), spoke.GetIdx(), {1: Chem.BondType.SINGLE, 2: Chem.BondType.DOUBLE, 3: Chem.BondType.TRIPLE}[order])
    for atom in joined.GetAtoms():
        if atom in charged or atom.GetIdx() in {a.GetIdx() for a in positive + negative}:
            atom.SetFormalCharge(0)
            atom.SetNoImplicit(True)
    return joined


def graph_of(smiles):
    molecule = Chem.MolFromSmiles(smiles) or Chem.MolFromSmiles(smiles, sanitize=False)
    if molecule is None:
        return None
    try:
        molecule.UpdatePropertyCache(strict=False)
        molecule = Chem.AddHs(molecule)
        if len(Chem.GetMolFrags(molecule)) > 1:
            molecule = joined_salt(molecule)
            if molecule is None:
                return None
        Chem.Kekulize(molecule, clearAromaticFlags=True)
    except Exception:
        return None
    if len(Chem.GetMolFrags(molecule)) > 1:
        return None
    if any(a.GetIsotope() for a in molecule.GetAtoms()) or sum(a.GetFormalCharge() for a in molecule.GetAtoms()):
        return None
    atoms = [a.GetSymbol() for a in molecule.GetAtoms()]
    bonds = [[b.GetBeginAtomIdx(), b.GetEndAtomIdx(), int(b.GetBondTypeAsDouble())] for b in molecule.GetBonds()]
    if len(atoms) > MOST_ATOMS or any(order < 1 for *_, order in bonds) or "*" in atoms:
        return None
    return atoms, bonds


def matches_formula(atoms, formula):
    if "+" in formula or "-" in formula:
        return False
    return chemical_elements.simple_formula_parser(formula) == {symbol: atoms.count(symbol) for symbol in set(atoms)}


def known_facts(cas):
    facts = {}
    for name, (lookup, methods) in KNOWN_FACTS.items():
        found = None
        for method in methods or (None,):
            try:
                found = lookup(cas, method=method) if method else lookup(cas)
            except (ValueError, KeyError):
                found = None
            if found is not None:
                break
        if found is not None:
            facts[name] = rounded(found, 4)
    return facts


def heat_of(cas):
    for method in TRUSTED_HEATS:
        try:
            heat = Hfg(cas, method=method)
        except ValueError:
            heat = None
        if heat is not None:
            return heat / 1000, method
    return None


table = [element_row(number) for number in range(1, 119)]
gas_heat = {row["symbol"]: row["gasHeat"] for row in table}
names, heats, seen = [], [], set()
pubchem_db.autoload_main_db()
small = Path(chemicals.__file__).parent / "Identifiers" / "chemical identifiers pubchem small.tsv"
curated = {line.split("\t")[1] for line in small.read_text().splitlines()}
pubchem_db.finish_loading()
for metadata in pubchem_db.CAS_index.values():
    cas = metadata.CASs
    heat = heat_of(cas)
    heavy = sum(count for symbol, count in chemical_elements.simple_formula_parser(metadata.formula).items() if symbol != "H") if metadata.formula.isalnum() else MOST_ATOMS
    if cas not in curated and heat is None and heavy > EVERY_NAME_UP_TO:
        continue
    graph = graph_of(metadata.smiles)
    if graph is None or len(graph[0]) < 2:
        continue
    atoms, bonds = graph
    if not matches_formula(atoms, metadata.formula) or "(1+)" in metadata.common_name:
        continue
    key = Chem.CanonSmiles(metadata.smiles) if Chem.MolFromSmiles(metadata.smiles) else metadata.smiles
    if key in seen:
        continue
    seen.add(key)
    label = metadata.common_name
    if label.replace("-", "").isdigit():
        continue
    names.append({"name": label, "cid": int(metadata.pubchemid), "atoms": atoms, "bonds": bonds, "facts": known_facts(cas)})
    if heat and all(gas_heat[a] is not None for a in atoms):
        heats.append({"name": label, "atoms": atoms, "bonds": bonds, "atomize": round(sum(gas_heat[a] for a in atoms) - heat[0], 1), "source": heat[1]})
for label, smiles in EXTRA_NAMES.items():
    graph = graph_of(smiles)
    if graph is None:
        print("cannot read", label)
        continue
    atoms, bonds = graph
    names.append({"name": label, "cid": 0, "atoms": atoms, "bonds": bonds, "facts": {}})
for filename, rows in (("elements", table), ("names", names), ("heats", heats)):
    (OUT / f"{filename}.json").write_text(json.dumps(rows, separators=(",", ":")))
    print(filename, len(rows))
