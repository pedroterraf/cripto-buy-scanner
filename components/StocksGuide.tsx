import { CRITERIA, DCF, LIMITS } from "@/lib/stocks-config";

const GROUPS = [
  { key: "clase", title: "Los 6 fundamentales" },
  { key: "calidad", title: "Segunda opinión: calidad" },
  { key: "precio", title: "Segunda opinión: precio" },
] as const;

/** Ruta /acciones/criterios: qué mide cada criterio y cómo sale el veredicto. */
export function StocksGuide() {
  return (
    <div className="project-view">
      <header className="topbar">
        <div>
          <h1>Criterios</h1>
          <div className="stamp">Los 6 de la clase y una segunda opinión</div>
        </div>
      </header>
      <div className="thesis">
        <div className="guide-copy">
          <section>
            <h2>Cómo leerlo</h2>
            <p>
              La lista se arma con los 6 fundamentales de la clase. Si cumple los 6 es excelente; con 5, buena.
              Un dato que falta no cuenta como cumplido.
            </p>
            <p>
              Los otros 10 criterios son una segunda opinión, inspirada en las cartas de Buffett: ocho
              miran la calidad del negocio y dos el precio. De ahí salen el veredicto y la zona de
              compra, y qué empresas de 5 entraron a la lista. Las que cumplen los 6 entraron todas.
            </p>
            <p>
              Una acción muy por debajo de su máximo no es barata por eso: puede haber caído porque el
              negocio empeoró. Lo interesante es una caída grande con los 6 intactos.
            </p>
          </section>
          {GROUPS.map((group) => (
            <section key={group.key}>
              <h2>{group.title}</h2>
              <ul>
                {CRITERIA.filter((item) => item.group === group.key).map((item) => (
                  <li key={item.key}>
                    <b className="stk-guide-label">{item.label}</b>: {item.rule}. {item.why}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <section>
            <h2>Veredicto</h2>
            <ul>
              <li>Buena: cumple al menos 60% de los criterios de calidad que se pudieron medir.</li>
              <li>Regular: entre 40% y 60%. Floja: menos de 40%.</li>
              <li>
                Las buenas se separan por precio: barata si cumple los dos criterios de precio, razonable
                si cumple uno, sin descuento si no cumple ninguno.
              </li>
            </ul>
          </section>
          <section>
            <h2>Límites</h2>
            <ul>
              <li>
                El precio se actualiza cada minuto en la ficha y cada 5 en la lista. Los balances salen
                una vez por trimestre: no existen en tiempo real.
              </li>
              <li>
                El valor estimado parte de la caja libre actual, crece como máximo{" "}
                {DCF.maxGrowth * 100}% anual y descuenta al {DCF.discount * 100}%. Es una referencia
                gruesa: castiga a las que están invirtiendo fuerte y favorece a las que ya no necesitan
                invertir. No mira hacia adelante.
              </li>
              <li>
                En negocios de ciclos, como memorias, petróleo o refinerías, el último año puede ser un pico: el
                valor estimado sale inflado y parecen más baratas de lo que son.
              </li>
              <li>
                El margen de seguridad pedido es {LIMITS.marginOfSafety * 100}%. La caja libre no descuenta
                lo que se paga en acciones a empleados.
              </li>
              <li>
                En bancos y aseguradoras varios criterios no aplican. ETFs y empresas extranjeras que no
                presentan 10-K no se pueden analizar.
              </li>
              <li>
                Ventas y ganancia comparan los últimos 12 meses con los cierres anteriores; la caja, el último
                balance. La caja suma las inversiones de corto plazo. En la clase se mira a ojo en las barras:
                la regla de los 5 y los 3 años es la forma de medirlo acá.
              </li>
              <li>
                Las instituciones y la deuda/patrimonio salen de Finviz y se renuevan junto con los balances.
              </li>
              <li>
                Si una empresa no informa su deuda o su margen bruto en la SEC, se usa un límite seguro: todo lo que
                debe o el margen operativo. Solo sirve para aprobar, nunca para reprobar.
              </li>
              <li>Si falta un dato se muestra como sin dato y no suma ni resta.</li>
              <li>No es asesoramiento financiero.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
