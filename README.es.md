<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./public/logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./public/favicon.svg" />
    <img src="./public/favicon.svg" alt="Logo de Radicraft" width="88" />
  </picture>
</p>

<h1 align="center">Radicraft</h1>

<p align="center">
  <strong>Libre como un radical.</strong><br />
  <a href="./README.md">Read in English</a> · <a href="https://lboujon.github.io/radicraft/">Abrir versión Web</a>
</p>

**Radicraft** es un editor químico 2D y espacio de trabajo de química computacional que funciona 100% en local —en tu navegador o como aplicación nativa en Linux y Windows. Sin cuentas, sin suscripciones y sin dependencia de la nube.

<p align="center">
  <img src="./assets/koenigs-knorr-dark.png" alt="Espacio de trabajo de Radicraft mostrando una glicosilación de Koenigs-Knorr en modo oscuro con propiedades en vivo, aductos MS, nombre IUPAC e InChIKey" width="100%" />
</p>

| Constructor de inputs Gaussian 16 / ORCA | Importación inteligente y grid hexagonal (modo claro) |
| :---: | :---: |
| <img src="./assets/gaussian-orca-builder.png" alt="Constructor de inputs para Gaussian 16 y ORCA 5/6 en Radicraft" width="100%" /> | <img src="./assets/smart-import-light.png" alt="Importación inteligente con autocompletado de PubChem en modo claro" width="100%" /> |

---

## ¿Por qué Radicraft?

La mayoría de los editores químicos arrastran los mismos problemas: licencias caras, barras de herramientas recargadas ancladas en los años 2000 y nula conexión con la química computacional.

Radicraft apuesta por otro enfoque. Es open-source, ligero y está diseñado para sentirse moderno e intuitivo desde el primer clic. En lugar de saturar la pantalla, mantiene una interfaz minimalista integrando las herramientas que de verdad aceleran un flujo computacional: pasa de un boceto 2D a archivos de entrada, análisis de resultados y figuras de publicación en un solo lugar.

---

## Qué puedes hacer con él

### Dibujo 2D listo para publicación
Dibuja estructuras limpias con estilos ACS, RSC y Wiley listos desde el primer momento, junto a ecuaciones LaTeX (`\ce{}`) nativas, orbitales atómicos y moleculares, y una biblioteca de plantillas que puedes ampliar con tus propios esqueletos. Exporta directamente a SVG vectorial, PDF, PNG a 600 DPI o formatos estándar como CDXML y SMILES.

### Propiedades en vivo y estereoquímica
Radicraft calcula fórmula, masa exacta, aductos ESI-MS, nombre IUPAC y descriptores CIP (*R*/*S*, *E*/*Z*) mientras dibujas. Refleja cualquier molécula respecto a un plano en un solo clic para generar su enantiómero, o selecciona dos estructuras para comprobar al instante si son idénticas, enantiómeros, diastereómeros o isómeros constitucionales.

### Del boceto 2D a Gaussian y ORCA
Olvídate del ciclo habitual de exportar y reconstruir. Genera inputs de Gaussian 16 (`.com`) y ORCA 5/6 (`.inp`) directamente desde tu dibujo 2D —con opciones de dispersión, solvatación y TD-DFT— o inspecciona confórmeros 3D MMFF94 y matrices Z generados en segundo plano.

### Análisis de resultados y espectros vectoriales
Cuando termine un cálculo, arrastra el archivo `.log` o `.out` directamente al lienzo. Consulta energías SCF y de Gibbs, detecta frecuencias imaginarias de un vistazo y convierte tus resultados en espectros IR y UV-Vis (TD-DFT) vectoriales listos para exportar.

### Fotoquímica y perfiles de energía
Prepara figuras para mecanismos y estados excitados sin cambiar a otro programa de gráficos. Radicraft incluye diagramas de Jablonski editables y un generador de perfiles de coordenada de reacción compatible con `kcal/mol`, `kJ/mol` y `eV`.

---

## Instalación

### Web (sin instalar nada)
Abre **[https://lboujon.github.io/radicraft/](https://lboujon.github.io/radicraft/)** en cualquier navegador moderno. Funciona offline como PWA y guarda tus dibujos en local.

### iOS y iPadOS (iPhone, iPad y Apple Pencil)
Radicraft funciona a pantalla completa como aplicación independiente en iPhone y iPad, con soporte táctil, Apple Pencil y pellizco con dos dedos para hacer zoom:
1. Abre **[https://lboujon.github.io/radicraft/](https://lboujon.github.io/radicraft/)** en **Safari**.
2. Pulsa **Compartir** -> **Añadir a pantalla de inicio**.
3. Abre **Radicraft** directamente desde tu pantalla de inicio.

### Linux (aplicación de escritorio nativa)
Descarga el paquete `.AppImage` o `.deb` desde [**Releases**](https://github.com/LBoujon/radicraft/releases), o instálalo desde el código fuente (requiere **Node.js >= 18** y `npm`):

```bash
git clone https://github.com/LBoujon/radicraft.git
cd radicraft
./install-linux.sh
```

Compila Radicraft, añade el comando `radicraft` a tu terminal y crea el lanzador con icono en tu menú de aplicaciones.

### Windows (instalador `.exe` o versión portable)
**Opción A — Descargar el `.exe` compilado (recomendado):**
1. Entra en [**Releases**](https://github.com/LBoujon/radicraft/releases).
2. Descarga **`Radicraft Setup x.x.x.exe`** (instalador clásico con accesos directos en Escritorio y Menú Inicio) o el **`.exe` portable**.
3. Ejecuta el instalador y abre **Radicraft**.

**Opción B — Compilar desde el código fuente (PowerShell):**
```powershell
git clone https://github.com/LBoujon/radicraft.git
cd radicraft
npm install
npm run desktop:build:win
```
Los ejecutables `.exe` aparecerán automáticamente dentro de la carpeta `release/`.

---

## Cómo citar Radicraft

Si utilizas Radicraft en un artículo, tesis o material docente, puedes citarlo mediante el archivo [`CITATION.cff`](./CITATION.cff) de este repositorio (con el botón *"Cite this repository"* de GitHub).

## Licencia

Distribuido bajo licencia **MIT** — consulta [`LICENSE`](./LICENSE) para más detalles.
