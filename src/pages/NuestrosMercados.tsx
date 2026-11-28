import { Card } from "@/components/ui/card";
import { icono } from "@/lib/iconos";
import { useContenidoMercados } from "@/lib/contenidos";

const NuestrosMercados = () => {
  const c = useContenidoMercados();
  const markets = c.sectores;
  const hayEncabezadoExperiencia = Boolean(c.capacidades_titulo || c.capacidades_destacado || c.capacidades_descripcion);

  return (
    <>      {/* Hero Section */}
      <section className="pt-28 md:pt-32 lg:pt-36 pb-20 gradient-secondary text-white">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="max-w-4xl mx-auto text-center animate-fade-in">
            {c.encabezado_titulo && (
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold mb-6">
                {c.encabezado_titulo}
              </h1>
            )}
            {c.encabezado_descripcion && (
              <p className="text-lg md:text-xl text-white/90 leading-relaxed whitespace-pre-line">
                {c.encabezado_descripcion}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Markets Grid */}
      <section className="py-20 bg-gradient-subtle">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {markets.map((market, index) => {
              const Icon = icono(market.icono);
              return (
                <Card
                  key={index}
                  className="p-8 hover:shadow-primary transition-all duration-300 hover:-translate-y-2 group animate-fade-up"
                  style={{ animationDelay: `${index * 80}ms` }}
                >
                  <div className="w-16 h-16 rounded-xl gradient-primary flex items-center justify-center mb-6 group-hover:animate-float">
                    <Icon className="text-primary-foreground" size={32} />
                  </div>
                  <h3 className="text-2xl font-semibold mb-4 group-hover:text-primary transition-colors">
                    {market.titulo}
                  </h3>
                  {market.descripcion && (
                    <p className="text-muted-foreground leading-relaxed whitespace-pre-line">
                      {market.descripcion}
                    </p>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Capabilities Section: se omite si no hay encabezado ni recuadros */}
      {(hayEncabezadoExperiencia || c.capacidades.length > 0) && (
        <section className="py-20 bg-background">
          <div className="container mx-auto px-4 lg:px-8">
            <div className="max-w-5xl mx-auto">
              {hayEncabezadoExperiencia && (
                <div className="text-center mb-12 animate-fade-in">
                  {(c.capacidades_titulo || c.capacidades_destacado) && (
                    <h2 className="text-3xl md:text-4xl font-bold mb-4">
                      {c.capacidades_titulo}{" "}
                      {c.capacidades_destacado && <span className="text-gradient">{c.capacidades_destacado}</span>}
                    </h2>
                  )}
                  {c.capacidades_descripcion && (
                    <p className="text-lg text-muted-foreground max-w-3xl mx-auto whitespace-pre-line">
                      {c.capacidades_descripcion}
                    </p>
                  )}
                </div>
              )}

              {c.capacidades.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {c.capacidades.map((cap, i) => (
                    <Card key={i} className={`p-8 border-l-4 ${i % 2 === 0 ? "border-l-primary" : "border-l-secondary"}`}>
                      <h3 className="text-xl font-semibold mb-4">{cap.titulo}</h3>
                      {cap.texto && (
                        <p className="text-muted-foreground leading-relaxed whitespace-pre-line">{cap.texto}</p>
                      )}
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </>  );
};

export default NuestrosMercados;
