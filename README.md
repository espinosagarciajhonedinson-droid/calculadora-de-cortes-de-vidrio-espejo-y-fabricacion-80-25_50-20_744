# Calculadora inteligente de cotizaciones (Aluminio + Vidrio)

Aplicación web (PWA) y base de APK Android (WebView) para cotizar trabajos de **ventanas, divisiones, puertas y espejos** en aluminio y vidrio, con:

- Cálculo automático de área (cm/m → m²)
- Cálculo de perfiles por sistema (barras estándar de 6 m) + optimización de cortes
- Cálculo de vidrio/espejo por lámina base + optimizador de cortes con visualización
- Extras (transporte, silicona, accesorios, otros) + mano de obra/ganancia (porcentaje o valor fijo)
- Guardado/edición de cotizaciones (local) + exportación a PDF
- Corrección de zoom táctil (pinch-to-zoom) para planos/cortes

## Ejecutar la web (local)

Desde la raíz del repo:

```bash
python3 -m http.server 5173
```

Abrir `http://localhost:5173/www/`.

## Android (WebView)

El proyecto Android está en `android/`. El WebView carga los assets generados desde `www/` (se copian al compilar).

Notas:
- El zoom táctil está habilitado en el WebView (`setBuiltInZoomControls(true)` y `setDisplayZoomControls(false)`).
- El `viewport` en la web incluye `user-scalable=yes` y escalas min/max.

