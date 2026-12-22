# 24

Juego del 24 como aplicación web instalable (PWA) para iPhone: cuatro números del 1 al 13, combinarlos con + − × ÷ para llegar a 24.

- 1362 combinaciones con solución, calculadas de antemano con aritmética exacta y clasificadas en Fácil (245), Media (777), Difícil (281) y Experto (59).
- Pensado para mirar los números un segundo, apagar la pantalla y resolver de memoria: la combinación queda guardada aunque se cierre la app.
- Sin conexión, sin cuentas, sin anuncios, sin recolectar datos. Las estadísticas quedan solo en el teléfono.
- Cuidado de batería: fondo negro puro (OLED), sin animaciones ni temporizadores; con la app quieta no corre nada.

## Instalar en el iPhone

1. Abrir la dirección de GitHub Pages en **Safari**.
2. Compartir → **Agregar a inicio** (dejar activado "Abrir como app web" si aparece).
3. Abrirla una vez desde el ícono: desde ahí funciona sin conexión.

Borrar el ícono borra las estadísticas: Estadísticas → Copia de seguridad → Copiar datos, y guardarlo en Notas.

## Actualizar

En el iPhone, cerrar la app (deslizar hacia arriba) y abrirla dos veces: la primera descarga la versión nueva, la segunda la usa.

## Desarrollo

```sh
npm run icons   # PNG del ícono desde assets/icon.svg (rsvg-convert)
npm run build   # genera docs/data.js y sella la versión en docs/sw.js
npm test        # verifica cada solución, el peso y las reglas de batería
```

Sin dependencias: solo Node. GitHub Pages sirve la carpeta `docs/` tal cual.

### Cómo se mide la dificultad

Para cada combinación se buscan todas las soluciones y se agrupan las que son la misma escrita distinto (otro orden, signos invertidos, un × 1 en otro lugar). A cada una se le da un costo: fracciones +6, dividir un resultado +3 (dividir por una suma o resta de dos números +2, dividir dos números exactos +1), negativos +2, tener que retener dos resultados parciales a la vez +1, números intermedios de más de 48 +1 (más de 100 +2). Una solución "simple" cuesta 0.

- **Experto**: la solución más fácil cuesta 3 o más (fracciones, dividir resultados).
- **Difícil**: hace falta algún paso extra (costo 1 o 2) y hay menos de tres formas, o tiene una sola forma simple pero larga (tres niveles de paréntesis).
- **Media**: dos formas simples, o una sola pero directa; también si hay tres o más formas con un paso extra.
- **Fácil**: tres o más formas simples.

Los umbrales están en `scripts/build.mjs`; conviene recalibrarlos con el porcentaje de rendidas de cada nivel.
