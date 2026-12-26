<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./public/logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./public/favicon.svg" />
    <img src="./public/favicon.svg" alt="Radicraft logo" width="88" />
  </picture>
</p>

<h1 align="center">Radicraft</h1>

<p align="center">
  <strong>Free as a radical.</strong><br />
  <a href="./README.es.md">Leer en Español</a> · <a href="https://lboujon.github.io/radicraft/">Open Web App</a>
</p>

**Radicraft** is a 2D chemical editor and computational chemistry workspace that runs 100% locally—in your browser or as a native app on Linux and Windows. No accounts, no subscriptions, no cloud lock-in.

<p align="center">
  <img src="./assets/koenigs-knorr-dark.png" alt="Radicraft workspace showing a Koenigs-Knorr glycosylation scheme in dark mode with live molecular properties, MS adducts, IUPAC name, and InChIKey" width="100%" />
</p>

| Gaussian 16 / ORCA input builder | Smart import & hexagonal grid (light mode) |
| :---: | :---: |
| <img src="./assets/gaussian-orca-builder.png" alt="Gaussian 16 and ORCA 5/6 input builder in Radicraft" width="100%" /> | <img src="./assets/smart-import-light.png" alt="Smart import modal with live PubChem autocomplete in light mode" width="100%" /> |

---

## Why Radicraft?

Most chemical editors share the same drawbacks: expensive licenses, bloated toolbars stuck in the early 2000s, and zero connection to computational chemistry.

Radicraft takes a different approach. It is open-source, lightweight, and designed to feel modern and intuitive from the first click. Rather than cluttering the screen, it keeps the interface minimalist while integrating the tools that actually speed up a computational workflow: go from a 2D sketch to input files, output analysis, and publication figures in one place.

---

## What you can do with it

### Publication-ready 2D drawing
Draw clean structures with ACS, RSC, and Wiley presets ready out of the box, alongside native LaTeX (`\ce{}`) annotations, atomic and molecular orbitals, and a template library you can extend with your own scaffolds. Export straight to vector SVG, PDF, 600 DPI PNG, or standard formats like CDXML and SMILES.

### Live properties & stereochemistry
Radicraft tracks formula, exact mass, ESI-MS adducts, IUPAC names, and CIP (*R*/*S*, *E*/*Z*) labels as you draw. Reflect any molecule across a plane in one click to generate its enantiomer, or select two structures to immediately check if they are identical, enantiomers, diastereomers, or constitutional isomers.

### From 2D sketch to Gaussian & ORCA
Skip the usual export-and-rebuild routine. Generate Gaussian 16 (`.com`) and ORCA 5/6 (`.inp`) inputs directly from your 2D drawing—with dispersion, solvation, and TD-DFT options—or inspect 3D MMFF94 conformers and Z-Matrices generated in the background.

### Output analysis & vector spectra
When a job finishes, drop the `.log` or `.out` file straight onto the canvas. Check SCF and Gibbs energies, spot imaginary frequencies at a glance, and turn your calculations into clean, exportable vector IR and TD-DFT UV-Vis spectra.

### Photochemistry & energy profiles
Build figures for mechanistic and excited-state work without switching to a separate plotting tool. Radicraft includes editable Jablonski diagrams and a reaction coordinate generator supporting `kcal/mol`, `kJ/mol`, and `eV`.

---

## Installation

### Web (no installation)
Open **[https://lboujon.github.io/radicraft/](https://lboujon.github.io/radicraft/)** in any modern browser. It works offline as a PWA and keeps your drawings locally.

### iOS & iPadOS (iPhone, iPad & Apple Pencil)
Radicraft runs as a full-screen standalone app on iPhone and iPad with touch, Apple Pencil drawing, and two-finger pinch-to-zoom:
1. Open **[https://lboujon.github.io/radicraft/](https://lboujon.github.io/radicraft/)** in **Safari**.
2. Tap **Share** -> **Add to Home Screen**.
3. Launch **Radicraft** directly from your Home Screen.

### Linux (native desktop app)
Download the `.AppImage` or `.deb` package from [**Releases**](https://github.com/LBoujon/radicraft/releases), or install from source (requires **Node.js >= 18** and `npm`):

```bash
git clone https://github.com/LBoujon/radicraft.git
cd radicraft
./install-linux.sh
```

This builds Radicraft, installs the `radicraft` terminal command, and adds a desktop launcher with icon to your applications menu.

### Windows (`.exe` installer or portable)
**Option A — Prebuilt `.exe` (recommended):**
1. Go to [**Releases**](https://github.com/LBoujon/radicraft/releases).
2. Download **`Radicraft Setup x.x.x.exe`** (standard installer with Start Menu and Desktop shortcuts) or the **portable `.exe`**.
3. Run the installer and open **Radicraft**.

**Option B — Build locally from source (PowerShell):**
```powershell
git clone https://github.com/LBoujon/radicraft.git
cd radicraft
npm install
npm run desktop:build:win
```
The generated `.exe` files will appear inside the `release/` folder.

---

## Citing Radicraft

If you use Radicraft in a paper, thesis, or teaching material, you can cite it using the [`CITATION.cff`](./CITATION.cff) file in this repository (via GitHub's *"Cite this repository"* button).

## License

Released under the **MIT License** — see [`LICENSE`](./LICENSE) for details.
