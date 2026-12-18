# SimuTAC · Simulador docente de consola de TC

Simulador de la sala de control de un TC para el ciclo de **Técnico Superior en Imagen para el Diagnóstico y Medicina Nuclear** (RD 770/2014). El alumnado practica el flujo completo de una exploración con contraste, desde la preparación diaria del equipo hasta el envío al PACS. La práctica se organiza en supuestos prácticos y se evalúa por resultados de aprendizaje.

> Interfaz inspirada en el flujo de trabajo de consolas GE; no afiliado a GE HealthCare. Uso docente.
> Los pacientes, nombres y datos son ficticios. Todas las imágenes se generan por ordenador a partir de un paciente virtual 3D; ninguna procede de pacientes reales.

## Qué incluye

- **16 supuestos prácticos**, entre ellos abdomen portal, TCE, TEP, disección aórtica, hígado trifásico, uro-TC, insuficiencia renal, alergia al contraste, politrauma, perforación, colonografía, pediatría, mastectomía, paciente obeso, código ictus y flebo-TC. Cada uno recorre:
  - preparación del equipo (Daily Prep, calentamiento del tubo, Fast Cal);
  - identificación y consentimiento, vía venosa y posicionamiento;
  - topograma y Scan Rx (AutomA/SmartmA con Noise Index, ASiR-V, Dose Check);
  - inyector y SmartPrep;
  - adquisición, visor y posprocesado (MPR, MIP, MinIP, VR 3D, Retro Recon, Smart MAR);
  - PACS y cierre.
- **Laboratorio**: ventanas y UH, curvas de realce, cálculo de contraste, parámetros y dosis, artefactos.
- **Teoría** resumida por unidades, glosario y enlaces a Radiopaedia.
- **Autoevaluación** tipo test.
- **Evaluación**: cada técnico se identifica con su nombre y sus resultados se guardan en el equipo. Puede exportarlos en un archivo firmado, y el profesorado los importa en la vista «Profesor».

## Usar SimuTAC

### En el navegador (recomendado)

Abre **https://j4um3t.github.io/SimuTAC/** con Chrome o Edge. No hace falta instalar nada ni tener permisos de administrador.

- Para tenerlo como una aplicación más, pulsa **⤓ Instalar SimuTAC**: aparece abajo a la derecha, o en el icono de instalar de la barra de direcciones. Se añade al menú Inicio y funciona sin conexión.
- Los resultados de cada técnico se guardan en ese navegador. El alumno los exporta desde «Mi progreso» para entregarlos al profesor.

### Instalador de Windows (.exe)

En la página **Releases** está `SimuTAC-Setup-x.y.z.exe`. El instalador no lleva firma digital, así que Windows lo trata como de «editor desconocido»:

1. **Al descargarlo**, si el navegador lo bloquea:
   - En Edge: abre las descargas, pulsa «…» → **Conservar** → **Mostrar más** → **Conservar de todos modos**.
   - En Chrome: abre las descargas y elige la opción de descargar o conservar el archivo de todos modos.
2. **Al ejecutarlo**, si aparece «Windows protegió su PC», pulsa **Más información → Ejecutar de todas formas**.

En equipos gestionados (aulas, ordenadores corporativos) o con **Control inteligente de aplicaciones** activado, Windows puede bloquearlo sin ofrecer esa opción. En ese caso usa la versión del navegador.

La aplicación funciona sin conexión a internet y no envía datos a ningún servidor.

## Desarrollo

Hace falta Node.js 20 o posterior.

```powershell
npm install
npm start          # abre la aplicación en una ventana de Electron
npm run dist       # genera el instalador en dist/
```

La aplicación web está en `app/` (HTML, CSS y JavaScript sin dependencias). También puede servirse con cualquier servidor HTTP estático.

## Publicar una versión

El flujo `.github/workflows/release.yml` construye el instalador en GitHub Actions y lo adjunta a una Release cada vez que se sube una etiqueta `v*`:

```powershell
git tag v1.0.0
git push origin v1.0.0
```

## Fuentes

Los contenidos siguen el libro de texto del módulo de TC. Los textos del simulador son resúmenes propios. Radiopaedia se cita solo mediante enlaces; no se reproducen sus textos ni sus imágenes (licencia CC BY-NC-SA).

## Licencia

[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es): se puede usar y adaptar con fines docentes citando la autoría, sin uso comercial y compartiendo las adaptaciones con la misma licencia. Consulta el archivo `LICENSE`.
