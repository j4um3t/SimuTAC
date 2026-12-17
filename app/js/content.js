/* SimuTAC · Contenidos teóricos (resumen propio, parafraseado; ver bibliografía en «Acerca de») y glosario */
(function () {
  const ST = window.ST;
  const RP = 'https://radiopaedia.org/articles/', RQ = (q) => 'https://radiopaedia.org/search?q=' + encodeURIComponent(q);

  ST.theory = [
    {
      u: 'U1', t: 'Preparación de la exploración de TC', ra: 'RA1',
      sections: [
        { h: 'El equipo y su puesta en marcha', p: [
          'El TC multicorte consta de gantry (tubo de rayos X, filtros, colimadores y coronas de detectores que giran sobre un anillo deslizante), mesa motorizada, consola de mando y estación de trabajo para el posprocesado.',
          'Al empezar la jornada se enciende el sistema y se realiza el calentamiento del tubo (exposiciones sin paciente que elevan la temperatura del ánodo de forma progresiva). Protege el tubo, prolonga su vida útil y permite trabajar desde el primer disparo con la intensidad necesaria.',
          'Tras el calentamiento se hace la calibración de aire con el gantry vacío: iguala la respuesta de todos los detectores. Sin ella aparecen artefactos en anillo.',
          'Si el tubo pasa tiempo sin usarse se enfría y el sistema puede pedir un nuevo calentamiento. Antes de cualquier exposición sin paciente hay que comprobar que la sala está vacía y la puerta cerrada.',
        ] },
        { h: 'Material y accesorios', p: [
          'Antes de cada exploración se revisa: inyector y fungibles (jeringas, alargaderas, llaves), contraste (producto, caducidad, almacenamiento a temperatura ambiente protegido de la luz y calentador a 37 °C), material de venopunción, carro de paradas, oxígeno y aspiración.',
          'Accesorios de posicionamiento: cabezal, cuñas, soportes de brazos, cinchas, extensor de mesa e inmovilizadores pediátricos. Protección: delantales plomados para acompañantes y protectores de bismuto cuando el protocolo los contempla.',
        ] },
        { h: 'Datos preceptivos y valoración del paciente', p: [
          'Identificación activa: el paciente dice su nombre y fecha de nacimiento; se coteja con la pulsera, la petición y la lista de trabajo. Ante cualquier discrepancia no se explora hasta resolverla.',
          'Entrevista: alergias, reacciones previas a contrastes, función renal (creatinina / filtrado glomerular), diabetes y metformina, embarazo y lactancia, hipertiroidismo, asma, mieloma, ayuno, objetos metálicos, cirugías previas, peso y talla.',
          'Pacientes especiales: pediátricos (justificación, dosis mínima, inmovilización, acompañante protegido), embarazadas, ancianos, pacientes con movilidad reducida, inconscientes o politraumatizados (urgencia vital), obesos (límite de peso de la mesa y diámetro del gantry) y pacientes ansiosos.',
          'Se retiran los objetos metálicos del campo de exploración (producen artefactos), se ofrece bata y se explica la prueba, la duración, las instrucciones de respiración y las sensaciones normales del contraste.',
        ] },
        { h: 'Consentimiento informado y protección radiológica', p: [
          'La administración de contraste intravenoso requiere informar al paciente de la finalidad y los riesgos y obtener su consentimiento por escrito (Ley 41/2002). En la urgencia vital no se demora la prueba y se deja constancia. En menores firman los padres o tutores.',
          'Principios de justificación, optimización (ALARA) y limitación de dosis: un corte de más o de menos es un error. Se ajusta el rango al estrictamente necesario, se usan kV y mA adecuados al tamaño, se evita irradiar el cristalino y la tiroides cuando no forman parte del estudio, y se registra la dosis (CTDIvol y DLP).',
        ] },
      ],
      links: [['Calidad de imagen en TC', RP + 'ct-image-quality'], ['Protección radiológica (búsqueda)', RQ('radiation protection CT')]],
    },
    {
      u: 'U2', t: 'Medios de contraste en TC', ra: 'RA2',
      sections: [
        { h: 'Clasificación', p: [
          'Contrastes positivos (yodados, bario) y negativos (aire, CO₂, agua como contraste neutro). Los yodados se clasifican en iónicos o no iónicos, monómeros o dímeros, y por su osmolaridad: alta, baja o iso-osmolar respecto al plasma.',
          'Por vía intravenosa se usan contrastes yodados no iónicos de baja osmolaridad o iso-osmolares: menor incidencia de reacciones adversas. Los iónicos de alta osmolaridad no se emplean por vía IV.',
          'La concentración se expresa en mg de yodo por ml (300, 320, 350, 370 mgI/ml). La viscosidad aumenta con la concentración y disminuye al calentar el contraste a 37 °C.',
        ] },
        { h: 'Vías y métodos de administración', p: [
          'Intravenosa (bomba inyectora de doble cabezal: contraste y suero), oral (contraste positivo diluido, agua o contraste hidrosoluble si se sospecha perforación; el bario está contraindicado si hay sospecha de perforación), rectal y otras (intraarticular, intratecal…).',
          'El suero de arrastre empuja el bolo, aprovecha el contraste de la alargadera, compacta el bolo y reduce los artefactos por contraste denso en la vena subclavia y la cava superior.',
          'Sincronización: retardo fijo, bolus tracking (SmartPrep: ROI en el vaso de referencia, umbral de disparo y retardo diagnóstico) o bolo de prueba (se mide el tiempo al pico con un pequeño volumen).',
        ] },
        { h: 'Fases de realce', p: [
          'Arterial precoz (≈20–30 s o disparo con umbral): angioTC. Arterial tardía (≈35–45 s): lesiones hipervasculares hepáticas y páncreas. Portal (≈60–80 s): estudio general del abdomen. Nefrográfica (≈90–120 s): parénquima renal homogéneo. Excretora (≥5–10 min): vía urinaria opacificada.',
          'El tiempo real depende del gasto cardiaco, del flujo, del volumen y de la duración de la inyección: por eso en los estudios angiográficos se individualiza con bolus tracking.',
        ] },
        { h: 'Cálculo de la dosis y programación del inyector', p: [
          'Volumen = dosis (ml/kg) × peso. Yodo total (g) = volumen × concentración / 1000. Duración de la inyección = volumen / flujo. Volumen programado = contraste + suero.',
          'El flujo se adapta al calibre del catéter (24G amarillo ≈1,5 ml/s; 22G azul ≈3; 20G rosa ≈5; 18G verde ≈7) y al estado de la vena. Antes de armar el inyector se purga el aire y se comprueba visualmente que no quedan burbujas.',
        ] },
        { h: 'Venopunción', p: [
          'Función delegada que se realiza con autorización y según el protocolo del servicio. Se prefieren las venas del antebrazo o del dorso de la mano; la flexura del codo se acoda con los brazos elevados. No se canaliza en el brazo de una mastectomía con linfadenectomía, ni en extremidades con fístula o lesiones. En el estudio de troncos supraaórticos se prefiere el brazo derecho.',
          'Secuencia: higiene de manos y guantes, identificar e informar, compresor por encima, desinfección, punción con bisel hacia arriba, comprobar reflujo, retirar compresor, fijar y comprobar la permeabilidad con suero.',
        ] },
        { h: 'Indicaciones, contraindicaciones y reacciones', p: [
          'Factores de riesgo: reacción previa a contraste, asma, alergias graves, insuficiencia renal, diabetes con metformina, mieloma, hipertiroidismo, deshidratación. Se valora el filtrado glomerular y se consulta con el radiólogo; puede necesitarse hidratación, premedicación o una alternativa sin contraste.',
          'Sensaciones normales: calor, sabor metálico, sensación de orinar. Reacciones adversas: leves (náuseas, urticaria limitada), moderadas (urticaria extensa, broncoespasmo leve) y graves (anafilaxia). Actuación: detener la inyección, avisar al radiólogo, mantener la vía, vigilar constantes y vía aérea, tener el carro de paradas preparado y registrar.',
          'Extravasación: detener, avisar, retirar el catéter, elevar el miembro, frío local, registrar el volumen y vigilar. Tras la prueba: observación 20–30 min, hidratación, información sobre reacciones tardías y, si procede, suspensión de la metformina y control de la función renal.',
        ] },
      ],
      links: [['Contrastes yodados', RP + 'iodinated-contrast-media-1'], ['Reacciones adversas', RP + 'iodinated-contrast-media-adverse-reactions'], ['Fases de contraste', RP + 'contrast-phases'], ['Nefropatía por contraste', RP + 'contrast-induced-nephropathy'], ['Bolus tracking (búsqueda)', RQ('bolus tracking')]],
    },
    {
      u: 'U3', t: 'Protocolos de aplicación en TC', ra: 'RA3',
      sections: [
        { h: 'Posicionamiento', p: [
          'Decúbito supino en la mayoría de estudios, prono en casos concretos (colonografía, algunas urografías). Cabeza primero para cráneo, cuello, tórax y abdomen; pies primero para miembros inferiores y para facilitar el acceso en algunos casos.',
          'Brazos elevados en tórax y abdomen (evitan el endurecimiento del haz y el ruido); junto al cuerpo en cráneo y cuello. El paciente se centra en el isocentro con los láseres: la altura de mesa sitúa el plano medio coronal en el isocentro.',
          'La orientación registrada en la consola (HFS, FFS, HFP…) debe coincidir con la real: si no, la lateralidad de las imágenes queda invertida.',
        ] },
        { h: 'Petición y topograma', p: [
          'Interpretar la petición: datos del paciente, servicio, prueba, datos clínicos, prioridad. Se selecciona el protocolo adecuado del árbol de protocolos del equipo y se adapta al paciente.',
          'El topograma (scout) se adquiere con el tubo fijo y la mesa en movimiento (AP/PA o lateral) y sirve para planificar las series. Debe abarcar toda la anatomía a estudiar sin excederse. Con mA automático, el tamaño estimado en el topograma determina la intensidad.',
        ] },
        { h: 'Parámetros técnicos', p: [
          'Tipo de adquisición (axial / helicoidal), rango (inicio y fin), colimación, grosor y reconstrucción (intervalo), pitch (desplazamiento de la mesa por rotación / colimación), tiempo de rotación, kV, mA (fijo o modulado con un índice de ruido), filtro de reconstrucción (kernel), reconstrucción iterativa, SFOV y DFOV, inclinación del gantry e instrucciones de respiración.',
          'El SFOV (campo de medida) debe abarcar al paciente: no puede cambiarse después. El DFOV (campo de visualización) se elige para la reconstrucción y no puede ser mayor que el SFOV.',
          'Dosis: CTDIvol (dosis media en el volumen de una rotación, depende de kV, mAs y pitch) y DLP (CTDIvol × longitud). La dosis efectiva se estima multiplicando el DLP por un coeficiente según la región. Se comparan con los niveles de referencia.',
        ] },
        { h: 'Protocolos y ficha de exploración', p: [
          'Cada región tiene protocolos generales (cráneo, cuello, tórax, abdomen-pelvis, angioTC, urografía, colonografía, pediátricos, politrauma). Se validan y adaptan al paciente y a la indicación clínica.',
          'La ficha de exploración recoge técnico, fecha, protocolo, contraste (producto, volumen, flujo, lote), vía, dosis (CTDIvol, DLP) e incidencias.',
        ] },
      ],
      links: [['Protocolo abdomen-pelvis', RP + 'ct-abdomen-pelvis-protocol-1'], ['Protocolo TAP', RP + 'ct-chest-abdomen-pelvis-protocol-2'], ['Protocolo politrauma', RP + 'trauma-ct-protocol'], ['Colonografía TC', RP + 'ct-colonography'], ['Pitch (búsqueda)', RQ('pitch CT')]],
    },
    {
      u: 'U4', t: 'La imagen en las exploraciones tomográficas', ra: 'RA4',
      sections: [
        { h: 'Formación y lectura de la imagen', p: [
          'La imagen es una matriz de píxeles; cada vóxel representa la atenuación media de un volumen de tejido. Por convenio, la imagen axial se ve desde los pies: la derecha del paciente a la izquierda de la pantalla y la cara anterior arriba.',
          'Los números TC (unidades Hounsfield) expresan la atenuación respecto al agua: agua 0, aire −1000, grasa ≈ −100, partes blandas 20–70, sangre ≈ 40, hematoma agudo 60–80, hueso cortical ≈ 1000. El contraste yodado aumenta la atenuación de los tejidos que lo captan.',
        ] },
        { h: 'Ventanas', p: [
          'El ancho de ventana (WW) es el rango de UH representado en la escala de grises; el nivel (WL), su centro. Por debajo de WL − WW/2 el píxel es negro y por encima de WL + WW/2, blanco. Ventanas estrechas dan más contraste.',
          'Ejemplos orientativos: cerebro 80–100/40, subdural 200/75, mediastino 350–500/40–50, abdomen 400/40, hígado 150/70, pulmón 1500/−600, hueso 2000–3000/500–800.',
        ] },
        { h: 'Reconstrucción y posprocesado', p: [
          'Filtros (kernels): blandos para partes blandas (menos ruido), duros para hueso y pulmón (más resolución espacial y más ruido). Reconstrucción iterativa: reduce el ruido y permite bajar la dosis.',
          'Posprocesado: MPR (coronal, sagital, curvas), MIP (vasos y nódulos), MinIP (vía aérea), volume rendering (3D), endoscopia virtual. Para ello se reconstruyen cortes finos.',
        ] },
        { h: 'Calidad de imagen y artefactos', p: [
          'Parámetros de calidad: resolución espacial, resolución de contraste, ruido y presencia de artefactos. El ruido disminuye al aumentar los mAs o el grosor de corte, y aumenta con el tamaño del paciente y los filtros duros.',
          'Artefactos y corrección: endurecimiento del haz y metal (estrías; retirar objetos, reducción de metal), contraste denso en la vena (suero de arrastre, brazo adecuado), infrasaturación de fotones por los brazos (elevarlos), movimiento (apnea e inmovilización), anillos (calibración), truncamiento (SFOV adecuado y centrado), volumen parcial (cortes finos), ruido excesivo (técnica adecuada).',
          'Archivo: envío al PACS de todas las series, reconstrucciones e informe de dosis (DICOM). Copias impresas o en soporte digital cuando se solicitan.',
        ] },
      ],
      links: [['Ventanas en TC', RP + 'windowing-ct'], ['Unidades Hounsfield (búsqueda)', RQ('Hounsfield unit')], ['Artefactos en TC (búsqueda)', RQ('CT artifacts')], ['Reconstrucción iterativa (búsqueda)', RQ('iterative reconstruction')]],
    },
  ];

  ST.glossary = [
    ['ALARA', 'Principio de optimización: tan baja como sea razonablemente posible.'], ['Auto Voice', 'Mensajes grabados de respiración que el equipo reproduce sincronizados con la adquisición.'],
    ['Bolus tracking', 'Monitorización de la llegada del contraste con una ROI para disparar la adquisición al superar un umbral (SmartPrep en consolas GE).'], ['Bolo de prueba', 'Pequeño volumen de contraste para medir el tiempo al pico de realce.'],
    ['Colimación', 'Anchura del haz en el eje z (número de filas × anchura de fila).'], ['CTDIvol', 'Índice de dosis volumétrico: dosis media en el volumen explorado por rotación (mGy).'],
    ['DFOV', 'Campo de visualización: tamaño del área reconstruida.'], ['DLP', 'Producto dosis-longitud = CTDIvol × longitud explorada (mGy·cm).'],
    ['Extravasación', 'Salida del contraste fuera de la vena al tejido subcutáneo.'], ['Gantry', 'Estructura que aloja el tubo y los detectores.'],
    ['Isocentro', 'Centro de rotación del gantry; el paciente debe centrarse en él.'], ['Kernel', 'Filtro de reconstrucción (blando, estándar, hueso, pulmón).'],
    ['Landmark', 'Referencia anatómica que se marca con el láser como posición cero de la mesa.'], ['MAR', 'Algoritmo de reducción de artefactos metálicos.'],
    ['MIP', 'Proyección de máxima intensidad.'], ['MPR', 'Reconstrucción multiplanar.'], ['Noise Index (NI)', 'Ruido objetivo que el mA automático intenta mantener.'],
    ['PACS', 'Sistema de archivo y comunicación de imágenes.'], ['Pitch', 'Avance de la mesa por rotación dividido por la colimación.'],
    ['RIS', 'Sistema de información radiológica (citas, peticiones, lista de trabajo).'], ['ROI', 'Región de interés para medir densidad (UH) o disparar el bolus tracking.'],
    ['SFOV', 'Campo de medida: área dentro de la cual se recogen datos. No se puede cambiar tras adquirir.'], ['Suero de arrastre', 'Suero fisiológico inyectado tras el contraste.'],
    ['Topograma (scout)', 'Imagen de planificación adquirida con el tubo fijo y la mesa en movimiento.'], ['UH', 'Unidad Hounsfield: escala de atenuación con el agua = 0 y el aire = −1000.'],
    ['Ventana', 'Selección de ancho (WW) y nivel (WL) de la escala de grises.'], ['Worklist', 'Lista de trabajo DICOM con los pacientes citados.'],
  ];
})();
