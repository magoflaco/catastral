# Portal Catastral GYE 🗺️

Un visor de mapas catastrales interactivo y moderno para la ciudad de Guayaquil, desarrollado con **ArcGIS Maps SDK for JavaScript**.

Puedes visualizarlo [aquí](https://catastral.pages.dev/)

Este proyecto permite visualizar más de **700,000 predios urbanos** de manera eficiente mediante una estrategia de carga progresiva y fragmentación de datos.

![ArcGIS](https://img.shields.io/badge/ArcGIS-Maps%20SDK%204.29-blue)
![Python](https://img.shields.io/badge/Python-Data%20Processing-yellow)
![Status](https://img.shields.io/badge/Status-Production%20Ready-green)

## ✨ Características

- **Visualización Masiva**: Manejo fluido de +700k polígonos divididos en 108 sectores.
- **Carga Inteligente**: Los sectores se cargan automáticamente bajo demanda o en su totalidad (Load All) sin congelar el navegador.
- **Información Detallada**: Click en cualquier predio para ver Clave Catastral, Uso, Área, Linderos y Dimensiones.
- **Búsqueda Avanzada**:
  - Por Código Catastral (ej. `91-3449-3...`)
  - Por Dirección/Calle
  - Por Coordenadas (Lat/Lon)
  - Geocoding mundial (ArcGIS service)
- **Herramientas GIS**:
  - 📏 Medición de distancias y áreas.
  - 📍 Marcadores de ubicación.
  - 🗺️ Galería de 9 mapas base (Satélite, Oscuro, Calles, etc.).
  - 🖱️ Menú contextual (Click derecho) para copiar coordenadas (Decimal/DMS) o abrir en Google Maps.
- **Diseño Moderno**: Interfaz "Dark Mode" con efectos de glassmorphism, totalmente responsiva.

## 🚀 Instalación y Uso Local

No se requiere una base de datos compleja, solo un servidor web estático.

1.  **Clonar el repositorio**
    ```bash
    git clone https://github.com/tu-usuario/catastro-gye.git
    cd catastro-gye
    ```

2.  **Iniciar un servidor local**
    Puedes usar Python, npm, o cualquier servidor estático.
    ```bash
    # Opción con Python (recomendada)
    python -m http.server 8080
    ```

3.  **Abrir en el navegador**
    Ingresa a `http://localhost:8080`.

## 🛠️ Procesamiento de Datos

Los datos originales provienen de un Shapefile/GeoJSON masivo (>400MB). Para hacerlos viables en web, se procesan con el script `convert_shapefile.py`.

### Requisitos
- Python 3.x

### Funcionamiento
El script realiza lo siguiente:
1.  Lee el archivo maestro `PrediosUrbanos.geojson`.
2.  Limpia y simplifica los atributos (renombra campos, redondea coordenadas a 6 decimales).
3.  Divide los datos por **Sector** (campo `Codigo_Cat`).
4.  **Fragmentación (Chunking)**: Si un sector tiene >15,000 predios, lo divide en múltiples archivos (`part1`, `part2`...) para mantener cada archivo bajo los 8-10MB (ideal para límites de CDNs como Cloudflare Pages).
5.  Genera un índice `data/sectors_index.json` con metadatos y límites geográficos.

### Ejecución
```bash
python convert_shapefile.py
```
*Nota: Este proceso puede tardar 1-2 minutos.*

## 📦 Despliegue

Este proyecto está optimizado para desplegarse en **Cloudflare Pages**, GitHub Pages o Netlify.

- **Directorio de salida**: La raíz del proyecto.
- **Archivos estáticos**: `index.html`, `style.css`, `app.js` y la carpeta `data/`.
- **Límites**: Gracias al script de fragmentación, ningún archivo individual supera los 25MB (límite de Cloudflare).

## 📂 Estructura del Proyecto

```
├── data/                  # Archivos GeoJSON generados (NO editar manualmente)
│   ├── sectors_index.json # Índice maestro
│   ├── sector_1.geojson
│   ├── sector_48_part1.geojson
│   └── ...
├── app.js                 # Lógica principal (ArcGIS API)
├── convert_shapefile.py   # Script de procesamiento de datos ETL
├── index.html             # Interfaz de usuario
├── style.css              # Estilos (Dark theme)
└── README.md              # Documentación
```

## 📄 Licencia

Este proyecto es para fines educativos y de visualización. Los datos catastrales pertenecen a la entidad municipal correspondiente.
