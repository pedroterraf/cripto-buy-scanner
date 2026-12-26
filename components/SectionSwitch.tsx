import Link from "next/link";

/** Cripto y Acciones son secciones aparte: cada una con su layout, datos y pestañas. */
export function SectionSwitch({ current }: { current: "cripto" | "acciones" }) {
  return (
    <nav className="section-switch" aria-label="Sección">
      <Link href="/" prefetch={false} aria-current={current === "cripto" ? "true" : undefined}>
        Cripto
      </Link>
      <Link
        href="/acciones"
        prefetch={false}
        aria-current={current === "acciones" ? "true" : undefined}
      >
        Acciones
      </Link>
    </nav>
  );
}
