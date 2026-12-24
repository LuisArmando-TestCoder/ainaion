"""Turns every name worked out from structure back into a structure with OPSIN and compares the two.

node scripts/matter/name-all.ts names.json named.json
python scripts/matter/check-names.py names.json named.json opsin.jar
"""
import json
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path

from rdkit import Chem

REFERENCE = (Path(__file__).parent / "export-reference.py").read_text()
MOST_ATOMS = 400
exec(REFERENCE[REFERENCE.index("def joined_salt") : REFERENCE.index("def matches_formula")])
USUAL_PAIRS = {"C": 4, "N": 3}


def pairs_held(molecule):
    held = [0] * len(molecule["atoms"])
    for start, end, pairs in molecule["bonds"]:
        held[start] += pairs
        held[end] += pairs
    return held


def fingerprint(molecule):
    drawn = Chem.RWMol()
    for symbol, held in zip(molecule["atoms"], pairs_held(molecule)):
        atom = Chem.Atom(symbol)
        atom.SetNoImplicit(True)
        atom.SetIsotope(held + 1)
        drawn.AddAtom(atom)
    for start, end, _ in molecule["bonds"]:
        drawn.AddBond(start, end, Chem.BondType.SINGLE)
    return Chem.MolToSmiles(drawn)


def with_chlorine(molecule, name):
    open_atoms = [i for i, (symbol, held) in enumerate(zip(molecule["atoms"], pairs_held(molecule))) if held == USUAL_PAIRS.get(symbol, 0) - 1]
    if len(open_atoms) != 1 or not name.endswith("yl"):
        return molecule, name
    joined = {"atoms": [*molecule["atoms"], "Cl"], "bonds": [*molecule["bonds"], [open_atoms[0], len(molecule["atoms"]), 1]]}
    return joined, f"{name} chloride"


def structures_of(names, opsin):
    with tempfile.TemporaryDirectory() as folder:
        asked, answered = Path(folder) / "names.txt", Path(folder) / "smiles.txt"
        asked.write_text("\n".join(names) + "\n")
        subprocess.run(["java", "-jar", opsin, "-osmi", asked, answered], check=True, capture_output=True)
        return answered.read_text().split("\n")


def verdict(molecule, smiles):
    if not smiles:
        return "not read by OPSIN"
    graph = graph_of(smiles)
    if graph is None:
        return "not comparable"
    return "same" if fingerprint({"atoms": graph[0], "bonds": graph[1]}) == fingerprint(molecule) else "different"


molecules, names = (json.loads(Path(path).read_text()) for path in sys.argv[1:3])
asked = [with_chlorine(molecule, name["text"]) for molecule, name in zip(molecules, names) if name["from"] == "structure"]
verdicts = [(verdict(molecule, smiles), name) for (molecule, name), smiles in zip(asked, structures_of([name for _, name in asked], sys.argv[3]))]
print(len(molecules), "molecules,", len(asked), "named from structure:", dict(Counter(kind for kind, _ in verdicts)))
for kind, name in verdicts:
    if kind != "same":
        print(f"{kind}: {name}")
