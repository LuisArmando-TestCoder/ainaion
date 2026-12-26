"""Writes down how well-known molecules are joined: python export-library.py <out.json>. Needs chemicals and rdkit. pack-library.ts packs what it writes."""
import json
import re
import sys
from pathlib import Path

import chemicals
from chemicals.identifiers import pubchem_db, search_chemical
from rdkit import Chem, RDLogger

RDLogger.DisableLog("rdApp.*")
HERE = Path(__file__).parent
MOST_ATOMS = 100
EARLIEST_COMPOUNDS = 10000
PLAIN_NAME = re.compile(r"[a-z]{4,}(?:[ -][a-z]{3,}){0,2}")
FACTS = {
    "melts": (chemicals.Tm, ("CRC_ORG", "CRC_INORG", "WEBBOOK", "COMMON_CHEMISTRY")),
    "boils": (chemicals.Tb, ("CRC_ORG", "CRC_INORG", "WEBBOOK", "COMMON_CHEMISTRY")),
    "ignites": (chemicals.T_autoignition, ("IEC", "NFPA")),
    "burnsFrom": (chemicals.LFL, ("IEC", "NFPA")),
}


def line_of(smiles):
    molecule = Chem.MolFromSmiles(smiles)
    if molecule is None or "." in smiles or "*" in smiles:
        return None
    if any(atom.GetIsotope() for atom in molecule.GetAtoms()) or Chem.GetFormalCharge(molecule):
        return None
    if any(atom.GetNumRadicalElectrons() for atom in molecule.GetAtoms()):
        return None
    Chem.RemoveStereochemistry(molecule)
    whole = Chem.AddHs(molecule)
    if not 3 <= whole.GetNumAtoms() <= MOST_ATOMS or molecule.GetNumAtoms() < 2:
        return None
    Chem.Kekulize(molecule, clearAromaticFlags=True)
    return Chem.MolToSmiles(molecule, kekuleSmiles=True, allHsExplicit=True, isomericSmiles=False)


def facts_of(cas):
    facts = {}
    for name, (lookup, methods) in FACTS.items():
        found = None
        for method in methods:
            try:
                found = found or lookup(cas, method=method)
            except (ValueError, KeyError):
                continue
        if found:
            facts[name] = round(float(found), 2)
    return facts


def famous_entry(name, wanted):
    try:
        found = search_chemical(wanted)
    except ValueError:
        return {"name": name, "cid": 0, "line": line_of(wanted), "facts": {}}
    return {"name": name, "cid": int(found.pubchemid), "line": line_of(found.smiles), "facts": facts_of(found.CASs)}


famous = [famous_entry(*each) for each in json.loads((HERE / "../../assets/matter/famous.json").read_text()).items()]
missing = [each["name"] for each in famous if each["line"] is None]
if missing:
    sys.exit(f"No structure for {', '.join(missing)}")
recorded = {line.split("|")[2] for line in (HERE / "../../assets/matter/names.txt").read_text().splitlines() if line.count("|") > 1}
small = Path(chemicals.__file__).parent / "Identifiers" / "chemical identifiers pubchem small.tsv"
curated = {line.split("\t")[1] for line in small.read_text().splitlines()}
pubchem_db.autoload_main_db()
pubchem_db.finish_loading()
others = []
numbered = [entry for entry in pubchem_db.CAS_index.values() if entry.pubchemid]
for entry in sorted(numbered, key=lambda each: int(each.pubchemid)):
    is_early = int(entry.pubchemid) < EARLIEST_COMPOUNDS and PLAIN_NAME.fullmatch(entry.common_name)
    if not (entry.CASs in curated or str(entry.pubchemid) in recorded or is_early):
        continue
    line = line_of(entry.smiles)
    if line:
        others.append({"name": entry.common_name, "cid": int(entry.pubchemid), "line": line, "facts": facts_of(entry.CASs)})
extra = json.loads((HERE / "extra-names.json").read_text())
others += [{"name": name, "cid": 0, "line": line, "facts": {}} for name, line in ((name, line_of(smiles)) for name, smiles in extra.items()) if line]
Path(sys.argv[1]).write_text(json.dumps({"famous": famous, "others": others}))
print(len(famous), "famous,", len(others), "others")
