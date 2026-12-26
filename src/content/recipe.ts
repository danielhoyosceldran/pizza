export type Lang = 'ca' | 'es';
export type Localized = Record<Lang, string>;

export type StepId =
  | 'mix'
  | 'rest'
  | 'folds'
  | 'cold'
  | 'divide'
  | 'proof'
  | 'preheat'
  | 'stretch'
  | 'bake1'
  | 'bake2';

export interface Step {
  id: StepId;
  n: number;
  title: Localized;
  /** Empty when the recipe gives no time. */
  time: Localized;
  /** One line to read while cooking. */
  glance: Localized;
  text: Localized;
  finish?: Localized;
}

export interface Recipe {
  hero: {
    kicker: Localized;
    title: Localized;
    lede: Localized;
    meta: { value: Localized; label: Localized }[];
  };
  ingredients: {
    title: Localized;
    yield: Localized;
    doughTitle: Localized;
    dough: { id: string; name: Localized; amount: Localized }[];
    doughNote: Localized;
    toppingsTitle: Localized;
    toppings: { id: string; label: Localized; text: Localized }[];
  };
  stepsTitle: Localized;
  steps: Step[];
  ideasTitle: Localized;
  ideas: { title: Localized; ingredients: Localized; method: Localized }[];
  footer: Localized;
}

export const recipe: Recipe = {
  hero: {
    kicker: { ca: "Recepta pas a pas", es: "Receta paso a paso" },
    title: { ca: "Pizza napolitana casolana", es: "Pizza napolitana casera" },
    lede: { ca: "Massa amb 12 hores de fermentació en fred, doble cocció i vora esponjosa. Guia completa, ingredient a ingredient.", es: "Masa con 12 horas de fermentación en frío, doble cocción y borde esponjoso. Guía completa, ingrediente a ingrediente." },
    meta: [
      {
        value: { ca: "~14 h", es: "~14 h" },
        label: { ca: "total", es: "total" }
      },
      {
        value: { ca: "2", es: "2" },
        label: { ca: "panets de 260 g", es: "bolas de 260 g" }
      },
      {
        value: { ca: "10", es: "10" },
        label: { ca: "passos", es: "pasos" }
      }
    ]
  },
  ingredients: {
    title: { ca: "Ingredients", es: "Ingredientes" },
    yield: { ca: "2 panets", es: "2 bolas" },
    doughTitle: { ca: "Per a la massa", es: "Para la masa" },
    dough: [
      {
        id: "flour",
        name: { ca: "Farina fluixa (tot ús)", es: "Harina floja (uso común)" },
        amount: { ca: "230 g", es: "230 g" }
      },
      {
        id: "strongFlour",
        name: { ca: "Farina de força", es: "Harina de fuerza" },
        amount: { ca: "230 g", es: "230 g" }
      },
      {
        id: "water",
        name: { ca: "Aigua", es: "Agua" },
        amount: { ca: "330 g", es: "330 g" }
      },
      {
        id: "oil",
        name: { ca: "Oli d'oliva verge extra", es: "Aceite de oliva virgen extra" },
        amount: { ca: "15 g", es: "15 g" }
      },
      {
        id: "salt",
        name: { ca: "Sal", es: "Sal" },
        amount: { ca: "8 g aprox.", es: "8 g aprox." }
      },
      {
        id: "sugar",
        name: { ca: "Sucre", es: "Azúcar" },
        amount: { ca: "5 g", es: "5 g" }
      },
      {
        id: "yeast",
        name: { ca: "Llevat fresc", es: "Levadura fresca" },
        amount: { ca: "0,5 g", es: "0,5 g" }
      }
    ],
    doughNote: { ca: "El sucre ajuda a daurar la vora al forn domèstic. El llevat: mida d'un cigró sec, o una punta de cullera si és sec.", es: "El azúcar ayuda a dorar el borde en el horno doméstico. La levadura: tamaño de un garbanzo seco, o una punta de cuchara si es seca." },
    toppingsTitle: { ca: "Farcit i estirat", es: "Relleno y estirado" },
    toppings: [
      {
        id: "base",
        label: { ca: "Base", es: "Base" },
        text: { ca: "Semolina o farina de fregir, per estirar", es: "Sémola o harina de freír, para estirar" }
      },
      {
        id: "sauce",
        label: { ca: "Salsa", es: "Salsa" },
        text: { ca: "Passata de tomàquet", es: "Tomate triturado (passata)" }
      },
      {
        id: "cheese",
        label: { ca: "Formatges", es: "Quesos" },
        text: { ca: "Mozzarella fresca ben escorreguda i Parmigiano Reggiano ratllat", es: "Mozzarella fresca bien escurrida y Parmesano Reggiano rallado" }
      },
      {
        id: "other",
        label: { ca: "Altres", es: "Otros" },
        text: { ca: "Pepperoni, alfàbrega fresca, sal i un rajolí d'oli verge extra", es: "Pepperoni, albahaca fresca, sal y un chorrito de aceite virgen extra" }
      }
    ]
  },
  stepsTitle: { ca: "Elaboració", es: "Elaboración" },
  steps: [
    {
      id: "mix",
      n: 1,
      title: { ca: "Mescla inicial", es: "Mezcla inicial" },
      time: { ca: "30 s", es: "30 s" },
      glance: { ca: "Tot al bol, llevat dissolt en l'aigua. Barrejar sense amassar.", es: "Todo al bol, levadura disuelta en el agua. Mezclar sin amasar." },
      text: { ca: "Barrejar la farina de força, la farina normal i el sucre en un bol. Dissoldre el llevat fresc en l'aigua i afegir-lo al bol amb l'oli d'oliva i la sal. Estrujar i barrejar fins que la massa estigui integrada sense amassar gaire.", es: "Mezclar la harina de fuerza, la harina normal y el azúcar en un bol. Disolver la levadura fresca en el agua y añadirla al bol con el aceite de oliva y la sal. Apretar y mezclar hasta que la masa esté integrada sin amasar demasiado." }
    },
    {
      id: "rest",
      n: 2,
      title: { ca: "Primer repòs", es: "Primer reposo" },
      time: { ca: "15–20 min", es: "15–20 min" },
      glance: { ca: "Tapat, 15–20 min.", es: "Tapado, 15–20 min." },
      text: { ca: "Tapar el bol (per exemple, amb un casquet de dutxa) i deixar que la massa es relaxi.", es: "Tapar el bol (por ejemplo, con un gorro de ducha) y dejar que la masa se relaje." }
    },
    {
      id: "folds",
      n: 3,
      title: { ca: "Rondes de plecs", es: "Rondas de pliegues" },
      time: { ca: "2–4 rondes · 15–20 min entre plecs", es: "2–4 rondas · 15–20 min entre pliegues" },
      glance: { ca: "Desenganxar, aixecar i doblegar la massa; girar 90°. Fins que quedi llisa.", es: "Despegar, levantar y doblar la masa; girar 90°. Hasta que quede lisa." },
      text: { ca: "Amb les mans humides, desenganxar la massa del fons del bol, aixecar-la i doblegar-la sobre si mateixa. Girar 90° i repetir fins que ja no permeti fer més plecs. Reposar tapada entre plecs, fins que la massa es vegi llisa.", es: "Con las manos húmedas, despegar la masa del fondo del bol, levantarla y doblarla sobre sí misma. Girar 90° y repetir hasta que ya no permita más pliegues. Reposar tapada entre pliegues, hasta que la masa se vea lisa." }
    },
    {
      id: "cold",
      n: 4,
      title: { ca: "Primera fermentació en fred", es: "Primera fermentación en frío" },
      time: { ca: "12 h · nevera", es: "12 h · nevera" },
      glance: { ca: "Tapat, d'un dia per l'altre.", es: "Tapado, de un día para otro." },
      text: { ca: "Tapar el bol i guardar-lo a la nevera, on la massa farà una fermentació llarga i acabarà d'amassar-se sola. D'un dia per l'altre.", es: "Tapar el bol y guardarlo en la nevera, donde la masa hará una fermentación larga y acabará de amasarse sola. De un día para otro." }
    },
    {
      id: "divide",
      n: 5,
      title: { ca: "Divisió de la massa", es: "División de la masa" },
      time: { ca: "~260 g / panet", es: "~260 g / bola" },
      glance: { ca: "Sobre una taula humida.", es: "Sobre una mesa húmeda." },
      text: { ca: "Treure la massa freda de la nevera a una taula lleugerament humida i dividir-la en porcions d'uns 260 g cadascuna.", es: "Sacar la masa fría de la nevera a una mesa ligeramente húmeda y dividirla en porciones de unos 260 g cada una." }
    },
    {
      id: "proof",
      n: 6,
      title: { ca: "Segona fermentació, temperatura ambient", es: "Segunda fermentación, temperatura ambiente" },
      time: { ca: "Unes hores", es: "Unas horas" },
      glance: { ca: "Boles tapades, fins que tinguin bombolles.", es: "Bolas tapadas, hasta que tengan burbujas." },
      text: { ca: "Formar boles i deixar-les reposar tapades perquè creixin, s'aplanin una mica per la seva alta hidratació i s'omplin de bombolles d'aire. El temps depèn de la temperatura de l'habitació.", es: "Formar bolas y dejarlas reposar tapadas para que crezcan, se aplanen un poco por su alta hidratación y se llenen de burbujas de aire. El tiempo depende de la temperatura de la habitación." }
    },
    {
      id: "preheat",
      n: 7,
      title: { ca: "Preescalfat del forn", es: "Precalentado del horno" },
      time: { ca: "~250 °C · mín. 45 min abans", es: "~250 °C · mín. 45 min antes" },
      glance: { ca: "Safata cap per avall a dalt. Calor a dalt i a baix.", es: "Bandeja boca abajo arriba. Calor arriba y abajo." },
      text: { ca: "Col·locar la safata cap per avall a la part superior (superfície plana). Preescalfar amb calor a dalt i a baix a la potència màxima del forn.", es: "Colocar la bandeja boca abajo en la parte superior (superficie plana). Precalentar con calor arriba y abajo a la potencia máxima del horno." }
    },
    {
      id: "stretch",
      n: 8,
      title: { ca: "Estirat i muntatge inicial", es: "Estirado y montaje inicial" },
      time: { ca: "", es: "" },
      glance: { ca: "Sobre semolina, des del centre amb els dits plans (mai de punta). A la pala: 2½ cullerades de passata, sal, oli.", es: "Sobre sémola, desde el centro con los dedos planos (nunca de punta). A la pala: 2½ cucharadas de tomate, sal, aceite." },
      text: { ca: "Col·locar el panet sobre una capa generosa de semolina. Estirar-lo des del centre cap enfora amb els dits plans (mai de punta), per no perdre les bombolles d'aire de la vora. Retirar l'excés de semolina, passar-lo a una pala, i condimentar amb dues cullerades i mitja de passata, sal i un toc d'oli.", es: "Colocar la bola sobre una capa generosa de sémola. Estirarla desde el centro hacia fuera con los dedos planos (nunca de punta), para no perder las burbujas de aire del borde. Retirar el exceso de sémola, pasarla a una pala, y condimentar con dos cucharadas y media de tomate, sal y un toque de aceite." }
    },
    {
      id: "bake1",
      n: 9,
      title: { ca: "Primera cocció (precocció)", es: "Primera cocción (precocción)" },
      time: { ca: "3–4 min", es: "3–4 min" },
      glance: { ca: "3–4 min · Vora inflada, sense color.", es: "3–4 min · Borde hinchado, sin color." },
      text: { ca: "Lliscar la pizza sobre la safata calenta. Objectiu: que la base es cuini per sota i la vora s'infli esponjosa, sense agafar color ni torrar-se.", es: "Deslizar la pizza sobre la bandeja caliente. Objetivo: que la base se cocine por debajo y el borde se hinche esponjoso, sin coger color ni tostarse." }
    },
    {
      id: "bake2",
      n: 10,
      title: { ca: "Segona cocció (acabat)", es: "Segunda cocción (acabado)" },
      time: { ca: "2–3 min · grill si en té", es: "2–3 min · grill si tiene" },
      glance: { ca: "2–3 min · Alfàbrega, mozzarella, pepperoni, parmesà. Grill si en té. Oli i tisores.", es: "2–3 min · Albahaca, mozzarella, pepperoni, parmesano. Grill si tiene. Aceite y tijeras." },
      text: { ca: "Treure la pizza (encara tova i blanca a dalt). Afegir alfàbrega fresca, mozzarella ben escorreguda, pepperoni i Parmigiano Reggiano. Tornar al forn per torrar per sobre i daurar la base.", es: "Sacar la pizza (todavía blanda y blanca por arriba). Añadir albahaca fresca, mozzarella bien escurrida, pepperoni y Parmesano Reggiano. Volver al horno para tostar por arriba y dorar la base." },
      finish: { ca: "Acabat final — un últim rajolí d'oli d'oliva verge extra i tallar amb tisores per conservar l'estructura interna de la vora.", es: "Acabado final — un último chorrito de aceite de oliva virgen extra y cortar con tijeras para conservar la estructura interna del borde." }
    }
  ],
  ideasTitle: { ca: "Idees", es: "Ideas" },
  ideas: [
    {
      title: { ca: "Margherita", es: "Margherita" },
      ingredients: { ca: "Passata · mozzarella · alfàbrega · oli", es: "Tomate · mozzarella · albahaca · aceite" },
      method: { ca: "Primera cocció amb passata. Treure, afegir la mozzarella a trossos i tornar-la al forn. Acabar amb alfàbrega fresca i un rajolí d'oli.", es: "Primera cocción con tomate. Sacar, añadir la mozzarella a trozos y volver al horno. Terminar con albahaca fresca y un chorrito de aceite." }
    },
    {
      title: { ca: "Marinara", es: "Marinara" },
      ingredients: { ca: "Passata · all · orenga · oli", es: "Tomate · ajo · orégano · aceite" },
      method: { ca: "Sense formatge. Passata, all laminat i orenga abans de la primera cocció. Un bon rajolí d'oli al final.", es: "Sin queso. Tomate, ajo laminado y orégano antes de la primera cocción. Un buen chorro de aceite al final." }
    },
    {
      title: { ca: "Diavola", es: "Diavola" },
      ingredients: { ca: "Passata · mozzarella · pepperoni · oli picant", es: "Tomate · mozzarella · pepperoni · aceite picante" },
      method: { ca: "Com la Margherita, afegint el pepperoni a la segona cocció perquè es torri una mica. Oli picant al final.", es: "Como la Margherita, añadiendo el pepperoni en la segunda cocción para que se tueste un poco. Aceite picante al final." }
    },
    {
      title: { ca: "Quatre formatges", es: "Cuatro quesos" },
      ingredients: { ca: "Mozzarella · gorgonzola · parmesà · provolone", es: "Mozzarella · gorgonzola · parmesano · provolone" },
      method: { ca: "Passata fina o res. A la segona cocció, repartir els quatre formatges. Deixar-la fins que faci bombolles.", es: "Tomate fino o nada. En la segunda cocción, repartir los cuatro quesos. Dejar hasta que burbujee." }
    },
    {
      title: { ca: "Prosciutto e funghi", es: "Prosciutto e funghi" },
      ingredients: { ca: "Passata · mozzarella · xampinyons · pernil cuit", es: "Tomate · mozzarella · champiñones · jamón cocido" },
      method: { ca: "Saltar els xampinyons en sec perquè no deixin aigua. Posar-los a la segona cocció i el pernil en sortir del forn.", es: "Saltear los champiñones en seco para que no suelten agua. Ponerlos en la segunda cocción y el jamón al sacarla." }
    },
    {
      title: { ca: "Napoli", es: "Napoli" },
      ingredients: { ca: "Passata · mozzarella · anxoves · olives · orenga", es: "Tomate · mozzarella · anchoas · aceitunas · orégano" },
      method: { ca: "Primera cocció amb passata. A la segona, mozzarella, anxoves i olives. Poca sal: les anxoves ja en porten.", es: "Primera cocción con tomate. En la segunda, mozzarella, anchoas y aceitunas. Poca sal: las anchoas ya llevan." }
    },
    {
      title: { ca: "Capricciosa", es: "Capricciosa" },
      ingredients: { ca: "Passata · mozzarella · pernil cuit · xampinyons · carxofes", es: "Tomate · mozzarella · jamón cocido · champiñones · alcachofas" },
      method: { ca: "Tot a la segona cocció, ben escorregut. Carxofes i xampinyons en làmines fines.", es: "Todo en la segunda cocción, bien escurrido. Alcachofas y champiñones en láminas finas." }
    },
    {
      title: { ca: "Bianca de patata", es: "Bianca de patata" },
      ingredients: { ca: "Patata · ceba · romaní · mozzarella · oli", es: "Patata · cebolla · romero · mozzarella · aceite" },
      method: { ca: "Sense passata. Patata en rodanxes molt fines, ceba i romaní sobre oli. A la segona cocció, mozzarella.", es: "Sin tomate. Patata en rodajas muy finas, cebolla y romero sobre aceite. En la segunda cocción, mozzarella." }
    },
    {
      title: { ca: "Vegetariana", es: "Vegetariana" },
      ingredients: { ca: "Passata · mozzarella · pebrot · carbassó · alberginia", es: "Tomate · mozzarella · pimiento · calabacín · berenjena" },
      method: { ca: "Rostir o saltar abans les verdures, que no portin aigua. Posar-les a la segona cocció.", es: "Asar o saltear antes las verduras para que no suelten agua. Ponerlas en la segunda cocción." }
    },
    {
      title: { ca: "Burrata i pesto", es: "Burrata y pesto" },
      ingredients: { ca: "Mozzarella · pesto · burrata · tomàquets cirerol", es: "Mozzarella · pesto · burrata · tomates cherry" },
      method: { ca: "Primera cocció amb mozzarella. En sortir, burrata a trossos, pesto i cirerols tallats.", es: "Primera cocción con mozzarella. Al sacarla, burrata a trozos, pesto y cherrys cortados." }
    }
  ],
  footer: { ca: "Pizza napolitana casolana · fermentació llarga en fred · doble cocció.", es: "Pizza napolitana casera · fermentación larga en frío · doble cocción." }
};
