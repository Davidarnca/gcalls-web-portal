# FPDF (código de terceros)

- Versión 1.9 (2026-05-31), de http://www.fpdf.org — copia exacta de https://github.com/Setasign/FPDF,
  commit `051b70e4c57dedc88df41b1eff1c62894e5f9ed0`.
- SHA-256 de `fpdf.php`: `d1ea5c753979a28396af2a0c7ea43af16e6e5510171704d650d5d68fb5cd6a56`.
- Licencia: ver `license.txt` (uso, copia y modificación libres).
- Solo se incluyen las fuentes Helvetica (`font/`), que son las que usa el PDF de cotizaciones.

**No editar `fpdf.php`.** Para actualizar, reemplazarlo por la nueva versión oficial y registrar aquí
versión, commit y SHA-256. Lo usa `public/api/config/cotizaciones-pdf.php`.

`logo-gcalls.jpg` es el isotipo de G-Calls (copia de `src/assets/logo.jpg`): el PDF lo usa cuando no
hay un logo subido en Contenidos → Identidad (FPDF no lee SVG).
