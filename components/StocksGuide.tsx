import { CRITERIA, DCF, LIMITS } from "@/lib/stocks-config";

const GROUPS = [
  { key: "calidad", title: "Calidad del negocio" },
  { key: "precio", title: "Precio" },
] as const;

const CORE = CRITERIA.filter((item) => item.core).map((item) => item.label.toLowerCase().replace("roe", "ROE"));

/** Ruta /acciones/criterios: qué mide cada criterio y cómo sale el veredicto. */
export function StocksGuide() {
  return (
    <div className="project-view">
      <header className="topbar">
        <div>
          <h1>Criterios</h1>
          <div className="stamp">Inspirados en Warren Buffett</div>
        </div>
      </header>
      <div className="thesis">
        <div className="guide-copy">
          <section>
            <h2>Cómo leerlo</h2>
            <p>
              Buffett no publicó una lista con números exactos. Estos 10 criterios resumen lo que repite
              en sus cartas y los umbrales que se suelen usar para medirlo. Ocho dicen si el negocio es
              bueno; dos, si el precio acompaña.
            </p>
            <p>
              Una acción muy por debajo de su máximo no es barata por eso: puede haber caído porque el
              negocio empeoró. Lo interesante es una caída grande con los criterios de calidad intactos.
            </p>
          </section>
          <section>
            <h2>Los 6 fundamentales</h2>
            <p>
              La lista principal muestra las que cumplen los seis: {CORE.join(", ")}. Si falta uno de esos
              datos, no entra. El precio va aparte: "compra hasta" es el valor estimado menos el margen
              de seguridad.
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
                El margen de seguridad pedido es {LIMITS.marginOfSafety * 100}%. La caja libre no descuenta
                lo que se paga en acciones a empleados.
              </li>
              <li>
                En bancos y aseguradoras varios criterios no aplican. ETFs y empresas extranjeras que no
                presentan 10-K no se pueden analizar.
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
