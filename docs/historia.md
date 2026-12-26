# Una sola respiración

**Concepto.** Un cuerpo de harina aprende a respirar, aguanta el aire en el fuego y lo suelta cuando lo cortas.

- **Protagonista:** la masa. Un único cuerpo que nunca se sustituye por corte: polvo, masa, bola, disco, pizza. Sin cara, ojos ni caricatura.
- **Pareja de baile:** quien lee. Las manos no se ven; solo lo que hacen. El scroll es la fuerza.
- **Arco:** dispersión → primer peso → alivio → tensión → sueño → separación → plenitud → amenaza → entrega → prueba → exhalación.
- **Final:** las tijeras cortan el borde y sale, en vapor, el aire que lleva dentro desde el paso 2. Al fondo espera la segunda bola: abre las Ideas.

## Los cuatro hilos

1. **La respiración.** Lo único que se mueve sin scroll. Empieza en el paso 2 y sale en el corte.

| Momento | Ciclo | Amplitud |
|---|---|---|
| Paso 2, reposo | 6 s | 1,5 % |
| Paso 4, nevera | 18 s | 0,5 % |
| Paso 6, ambiente | 4 s | 2,5 % |
| Pasos 9 y 10, horno | sin ciclo; el borde solo sube con el scroll | hasta el triple de alto |
| Corte | una exhalación | el borde baja un 6 % |

2. **La letra es materia y conserva el volumen.** Lo que pierde de alto lo gana de ancho: aplastada bajo el peso, estirada con el pliegue, hinchada en el horno, tostada en el grill. Solo en hero, 3, 8 y 10; en los pasos de calma no se deforma.
3. **El tiempo es lo más grande de cada paso**, y la anchura de la letra es la duración: «30 s» estrecho, «12 h» enorme. El paso 8 no tiene tiempo en la receta: ahí manda el título.
4. **Las motas.** El polvo de harina suspendido del hero se vuelve estrellas en la nevera, traza arcos de media vuelta en 12 h, y al encender el horno se descubre que son las motas del esmalte.

## Dirección de arte

**Escenario.** Suelo y fondo sin esquina, vacío. El color no es pintura, es la **luz de cada temperatura**. Los temas son dos diseños de luces de la misma obra: claro, el fondo encendido; oscuro, sala negra y contraluz.

| Luz | Dónde | Claro: fondo / foco / suelo | Texto | Oscuro: fondo / foco / suelo | Texto |
|---|---|---|---|---|---|
| `ambient`, rosa de zapatilla de punta | hero, ingredientes, 1, 2, 3, 5, 6, 8, final, ideas | `#F5B5AB` `#FBD0C6` `#EC9A8F` | `#3A0810` (7,8) | `#1A0508` `#4A1319` `#26090D` | `#FBC9BF` (10,2), títulos `#F39A8B` (7,0) |
| `cold` | 4 | `#A6C5DE` `#C6DCEC` `#8DB1CF` | `#0A1B30` (7,7) | `#050D18` `#143251` `#0B1A2B` | `#CFE3F4` (9,9) |
| `fire` | 7, 9, 10 | `#FF6A3D` `#FF8A5C` `#F4552B` | `#2A0406` (5,5) | `#160302` `#7A1A08` `#2B0703` | `#FFD9C2` (8,1) |

Contrastes sobre color plano; en la fase 5 se miden sobre píxeles reales. El bloque de lectura no pisa el 3D. Rojo tomate y verde albahaca solo existen como ingredientes.

**Tipografía** (OFL, autoalojadas, subconjunto latino, precargadas).
- **Anybody** variable (ancho 50–150, peso 100–900): títulos, tiempos y cantidades. Es la única que se comporta como masa.
- **Atkinson Hyperlegible Next** variable: lectura. No confunde cifras ni letras a un brazo de distancia.
- Escena: 72–350 px en escritorio, 50–190 px en móvil. Frase de un vistazo 29–32 / 25 px. Texto 19–21 / 18 px. Nada por debajo de 15 px. Sin etiquetas pequeñas en mayúsculas, sin tarjetas.

**Luz sobre la masa.** Principal alta desde la izquierda, relleno del color del fondo, contraluz desde atrás a la derecha, y luz transmitida cálida en las zonas finas.
**Texturas.** Harina mate en parches, piel lisa con poro muy leve, brillo húmedo solo en 3, 4 y 5, fibras en el sentido de la tracción. Relieve bajo: si parece roca, sobra relieve y falta translucidez.
**Regla contra las caras:** nunca dos huecos o burbujas a la misma altura; siempre asimetría.

## Guion

Coordenadas en **metros**: `y = 0` es el suelo, la base del cuerpo está en el origen. Focal equivalente a 35 mm. «Alto» = alturas de pantalla, con la parte fijada incluida. Los textos son los de `src/content/recipe.ts`, sin cambios.

Medidas de la masa, para que el volumen cuadre a la vista (ancho × alto): fin de mezcla 0,17 × 0,055; reposo 0,185 × 0,047; tras el frío 0,205 × 0,062; cada bola 0,12 × 0,072; tras la segunda fermentación 0,15 × 0,065; disco 0,28.

### Hero · 2,5 altos · ESPECTACULAR
- **Se ve:** la masa cae sobre la palabra PIZZA y las letras ceden. El golpe levanta una explosión de harina a contraluz que enseña el título (900 ms, una vez al cargar).
- **Metáfora:** un cuerpo con peso; el final del acto enseñado antes de empezar.
- **Scroll:** 0–0,25 se eleva y las letras recuperan su alto. 0,25–0,8 se deshace en polvo de abajo arriba: volvemos al principio. 0,8–1 la nube llena el encuadre.
- **Cámara:** (0; 0,09; 1,2), 85 mm → (0; 0,16; 0,7), 50 mm. **Luz:** `ambient`; el contraluz sube al 100 % con la nube.
- **Texto:** título, entradilla y los tres datos, legibles desde el primer pintado (son el LCP); el 3D entra detrás.
- **Transición:** la nube se posa en dos montones de harina.
- **Móvil:** tres líneas apiladas (PIZZA / NAPOLITANA / CASOLANA); la masa se apoya en la primera y la presión se reparte hacia abajo.

### Ingredientes · 2 altos · calma
- **Se ve:** dos sacos de papel de harina, abiertos, con su montón; agua en un vaso bajo de vidrio, aceite, sal, azúcar y una miga de levadura, **a escala real entre ellos**: 230 g de harina frente a 0,5 g de levadura. Esa desproporción es la escena.
- **Metáfora:** el reparto antes de la función.
- **Scroll:** cada materia se posa y su fila de texto se asienta con ella. Al final todo empieza a girar.
- **Tipografía:** la cantidad pesa lo que pesa: 330 g ancho y negro, 0,5 g estrecho y fino. Mínimo 24 px.
- **Cámara:** (0; 0,6; 0,7), 50 mm, picado de 40°. **Luz:** `ambient`, rasante.
- **Texto:** las dos listas completas y la nota. Los rellenos van solo en texto.
- **Transición:** el suelo cede y todo rueda hacia el centro.
- **Móvil:** la escena queda fija en el 35 % superior; la lista pasa por debajo a una columna.

### 1 · Mezcla · 2 altos · ESPECTACULAR
- **Se ve:** dos brazos de harina giran alrededor de un centro de agua, chocan, forman grumos y se cierran en una masa áspera. Integrada, no lisa, como dice la receta.
- **Metáfora:** galaxia que se condensa; del caos al primer peso.
- **Scroll:** 0–0,35 espiral. 0,35–0,7 los grumos se pegan. 0,7–1 el cuerpo cae y el suelo lo acusa.
- **Cámara:** (0; 0,48; 0,06) cenital → (0; 0,1; 0,9), 40 → 70 mm. **Luz:** lateral dura.
- **Transición:** al caer, todo se para. **Móvil:** cenital, espiral centrada en la mitad superior.

### 2 · Primer reposo · 1 alto · calma
- **Se ve:** la masa se ablanda, se extiende un 8 % y **toma aire por primera vez**. Baja el gorro de ducha transparente.
- **Metáfora:** soltar los hombros; un planeta consigue atmósfera, y es un gorro de ducha.
- **Scroll:** 0–0,6 se relaja y pierde rugosidad; 0,6–0,9 baja el gorro.
- **Cámara:** (0; 0,12; 1,1), 85 mm, quieta. **Luz:** baja un 15 %. **Transición:** el gorro se levanta.
- **Móvil:** cuerpo en el tercio superior, texto completo en una pantalla.

### 3 · Pliegues · 3 altos · ESPECTACULAR
- **Se ve:** el cuerpo pegado al suelo, estirado hasta salir por arriba. La mano queda fuera de cuadro.
- **Metáfora:** paso a dos con alguien a quien no se ve.
- **Scroll:** cuatro rondas de 0,25: estirar 40 %, doblar 35 %, girar 90° 15 %, descanso 10 %. La resistencia crece: las rondas suben 0,40, 0,34, 0,28 y 0,22 m, con la cámara acercándose para que la punta siempre salga de cuadro, y la piel pasa de rugosa a lisa.
- **Cámara:** (0; 0,16; 1,2), 85 mm, picado de 10°; gira el cuerpo, no ella. **Luz:** rasante, para las fibras.
- **Letra:** crece hacia el lado de la tracción y vuelve al soltar.
- **Transición:** cae redonda y la luz se enfría.
- **Móvil:** la columna sale por arriba de la pantalla; el título hace de suelo.

### 4 · Frío, 12 h · 2 altos · silencio
- **Se ve:** el cuerpo dormido bajo el gorro con vaho. Crece un 60 % sin que se note el momento. Detrás, las motas son estrellas y dejan trazos de larga exposición, media vuelta en 12 horas; pasa la luna.
- **Metáfora:** dormir. La sombra larga da media vuelta alrededor del cuerpo como la aguja de un reloj de 12 horas.
- **Scroll:** 0–0,1 cae el frío. 0,1–0,9 giran estrellas, luna y sombra, y crece la masa. 0,9–1 una franja vertical de luz cruza la escena: la puerta de la nevera al abrirse.
- **Cámara:** (0; 0,28; 1,15), 70 mm. **Luz:** `cold`, rasante.
- **Letra:** «12 h» gigante y fina, quieta. En claro las estrellas son motas azules sobre el fondo helado.
- **Móvil:** «12 h» arriba, cuerpo en medio, texto debajo.

### 5 · División · 1,5 altos
- **Se ve:** suelo húmedo. Un corte limpio; las dos mitades se separan con un hilo que se estira y rompe.
- **Metáfora:** la primera despedida; de solo a dúo.
- **Scroll:** 0–0,3 presión, 0,3–0,7 separación, 0,7–1 cada una se redondea.
- **Cámara:** (0; 0,35; 0,9), 50 mm. **Transición:** la segunda bola va al fondo, en penumbra, y se queda ahí hasta el final.
- **Móvil:** separación en diagonal, una abajo a la izquierda, otra arriba a la derecha.

### 6 · Segunda fermentación · 1 alto · calma
- **Se ve:** respiración plena. La bola crece, se aplana y se llena de burbujas de distinto tamaño bajo la piel.
- **Metáfora:** estar lista; un planeta que empuja desde dentro.
- **Scroll:** volumen +45 %, altura −10 %, burbujas a destiempo.
- **Cámara:** (0; 0,1; 0,8), 100 mm, muy cerca. **Luz:** contraluz cálido que atraviesa la piel fina.
- **Transición:** las motas se acercan hasta llenar el cuadro. **Móvil:** la bola sale por los dos lados; texto debajo.

### 7 · Precalentado · 2 altos · ESPECTACULAR
- **Se ve:** oscuridad con estrellas. Las resistencias pasan de gris a rojo y a naranja, y su luz descubre paredes, guías y la bandeja boca abajo, arriba. El cielo era el horno.
- **Metáfora:** amanecer. La amenaza; el único momento sin el cuerpo.
- **Scroll:** 0–0,25 solo estrellas. 0,25–0,7 se encienden. 0,7–1 reflejos en la bandeja y aire que tiembla, solo sobre el 3D.
- **Cámara:** (−0,06; 0,05; −0,08) → (−0,06; 0,05; 0,03) respecto al centro de la bandeja, 28 mm. **Luz:** las propias resistencias, `fire`.
- **Tema claro:** horno de esmalte blanco con motas oscuras; el mismo descubrimiento.
- **Transición:** la cámara sale y el resplandor queda como borde.
- **Móvil:** el horno ocupa el 37 % superior; la bandeja sirve de fondo al texto.

### 8 · Estirado · 2,5 altos · ESPECTACULAR
- **Se ve:** nube de sémola; la bola se abre en disco desde el centro y el aire huye al borde. Luego caen tomate, sal y aceite.
- **Metáfora:** la entrega.
- **Scroll:** 0–0,15 cae sobre sémola. 0,15–0,55 seis presiones planas de dentro afuera, huella ancha, nunca de punta, borde intacto. 0,55–0,65 salta la sémola sobrante. 0,65–1 tomate en espiral, sal, aceite.
- **Cámara:** (0; 0,2; 0,9) → (0; 0,9; 0,3), 50 mm. **Luz:** `ambient` con el fuego asomando detrás.
- **Letra:** el título se aplana y ensancha con el disco. **Transición:** la bandeja entra bajo el disco y la luz se vuelve naranja.
- **Móvil:** disco cenital de borde a borde en la mitad superior.

### 9 · Primera cocción · 1,5 altos
- **Se ve:** desde la boca del horno, el borde sube, blanco; se ve también el tomate.
- **Metáfora:** aguantar la respiración.
- **Scroll:** el borde pasa de 0,0165 a 0,035 m, con ampollas; el tomate pierde brillo. **Sin color**, porque la receta lo dice.
- **Cámara:** la de `oven/camera.ts`, unos 15–20° de picado: a ras de bandeja solo se veía el borde. **Luz:** `fire`, resistencia arriba. **Transición:** la bandeja sale medio cuerpo.
- **Móvil:** solo medio borde, enorme, entra por la derecha.

### 10 · Segunda cocción · 2,5 altos · ESPECTACULAR
- **Se ve:** caen albahaca, mozzarella, pepperoni y parmesano, en ese orden. Vuelve al fuego: el queso cede, el pepperoni se riza y el borde se dora por puntos.
- **Metáfora:** la prueba del fuego, y salir distinta.
- **Scroll:** 0–0,35 ingredientes; 0,35–0,9 fundido y dorado; 0,9–1 sale.
- **Cámara:** cenital con la bandeja fuera → (0; 0,25; 0,6), 60 mm, con la bandeja a medio entrar. **Luz:** grill al rojo desde arriba.
- **Letra:** se tuesta por arriba a la vez que el borde. **Transición:** el fuego baja y vuelve el rosa.
- **Móvil:** la pizza entra cortada por abajo; texto sobre suelo plano.

### Final · 1,5 altos
- **Se ve:** hilo de aceite, tijeras, dos cortes. Sale vapor y se ve la miga abierta. Luego, quietud total.
- **Cámara:** (0; 0,2; 0,5) → (0,06; 0,07; 0,3), hasta 100 mm. **Luz:** `ambient`, contraluz para el vapor.
- **Texto:** el acabado final de la receta. **Móvil:** el corte es vertical, hacia el lector.

### Ideas · altura natural · calma
- **Se ve:** la segunda bola sale de la penumbra. Falta decidir qué será.
- **Interacción:** lista de 10 nombres en letra grande. Al abrir uno, ingredientes y método se despliegan en su sitio y el disco cambia de cobertura (como mínimo, de color).
- **Móvil:** filas de 64 px a todo el ancho.

## Ritmo

Unos 25 altos más las ideas. Espectáculo: hero, 1, 3, 7, 8, 10. Calma: ingredientes, 2, 4, 6, ideas. Entre 7, 8 y 10 respira el 9. En cada paso la acción fuerte ocurre en el primer 60–70 %; el resto queda quieto para leer.

## Modo cocina

- **Barra fija abajo.** Escritorio: 10 pasos con la silueta de la masa en ese momento y su número; lo hecho queda relleno. Móvil: paso actual, su tiempo y el botón del modo cocina, 64 px de alto.
- **`Mode cuina` / `Modo cocina`:** a pantalla completa, sin 3D ni animación. Los diez números a la vista en dos filas, tiempo, título, frase de un vistazo a 26–34 px, texto completo, y abajo Anterior / Fet / Següent de 60–72 px. Abre por el paso que se estaba viendo o el primero sin hacer. Mantiene la pantalla encendida si el navegador lo permite.
- **Saltar es inmediato:** la escena aparece en su estado final, sin recorrer las intermedias.
- El texto de cada paso está siempre en el HTML y visible, sin esperar a ninguna animación.
- **Movimiento reducido:** una imagen fija por paso con fundido de 200 ms, sin fijados, respiración ni letra deformándose.

**Textos nuevos** (ca / es), solo de interfaz: Mode cuina / Modo cocina · Tancar / Cerrar · Fet / Hecho · Anterior / Anterior · Següent / Siguiente · y los de tema, idioma y reinicio que ya existían.

## Detalle opcional, si sobra presupuesto

La **prueba del dedo**: al tocar la masa se hunde un dedo y responde según su estado (recién mezclada no vuelve; tras el reposo, despacio; fría casi no cede; fermentada, a medias; horneada, no se hunde).

## Riesgos y plan B

| Riesgo | Plan B |
|---|---|
| Pliegue creíble (3) | No enseñar la unión: la luz baja al 30 % en el giro y el cuerpo reaparece plegado |
| Queso fundiendo (10) | Tres formas mezcladas (trozo, blando, charco) y brillo animado, sin hilos |
| Contacto entre letra y masa | La letra va delante y tapa el contacto |
| Coste de la letra variable | Solo `transform` por letra, con anchos fijados al cargar |
| La masa parece roca o plástico | Menos relieve, más translucidez y rugosidad variable |
