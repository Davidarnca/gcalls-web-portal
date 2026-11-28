import { Card } from "@/components/ui/card";
import { icono } from "@/lib/iconos";
import { useContenidoQueGestionamos } from "@/lib/contenidos";

// Clases completas (Tailwind no detecta nombres armados con texto)
const COLUMNAS_PASOS: Record<number, string> = {
  1: "md:grid-cols-1",
  2: "md:grid-cols-2",
  3: "md:grid-cols-3",
  4: "md:grid-cols-4",
  5: "md:grid-cols-5",
  6: "md:grid-cols-3",
};

const QueGestionamos = () => {
  const c = useContenidoQueGestionamos();
  const services = c.servicios;
  const hayEncabezadoMetodologia = Boolean(c.metodologia_titulo || c.metodologia_destacado || c.metodologia_descripcion);

  return (
    <>      {/* Hero Section */}
      <section className="pt-28 md:pt-32 lg:pt-36 pb-20 gradient-accent text-white">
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

      {/* Services Section */}
      <section className="py-20 bg-gradient-subtle">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="space-y-12">
            {services.map((service, index) => {
              const Icon = icono(service.icono);
              const features = service.items.split("\n").map((f) => f.trim()).filter(Boolean);
              return (
                <Card
                  key={index}
                  className="overflow-hidden hover:shadow-primary transition-all duration-300 animate-fade-up"
                  style={{ animationDelay: `${index * 100}ms` }}
                >
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 p-8 lg:p-10">
                    {/* Icon and Title */}
                    <div className="lg:col-span-1">
                      <div className="w-20 h-20 rounded-xl gradient-primary flex items-center justify-center mb-4 animate-float">
                        <Icon className="text-primary-foreground" size={40} />
                      </div>
                      <h3 className="text-2xl md:text-3xl font-semibold mb-3 hover:text-primary transition-colors">
                        {service.titulo}
                      </h3>
                      {service.descripcion && (
                        <p className="text-muted-foreground leading-relaxed whitespace-pre-line">
                          {service.descripcion}
                        </p>
                      )}
                    </div>

                    {/* Features */}
                    {features.length > 0 && (
                      <div className="lg:col-span-2">
                        {c.items_titulo && <h4 className="text-xl font-semibold mb-4">{c.items_titulo}</h4>}
                        <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {features.map((feature, featureIndex) => (
                            <li
                              key={featureIndex}
                              className="flex items-start gap-3 group"
                            >
                              <div className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center mt-0.5 group-hover:bg-primary/20 transition-colors">
                                <div className="w-2 h-2 rounded-full bg-primary" />
                              </div>
                              <span className="text-muted-foreground group-hover:text-foreground transition-colors">
                                {feature}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Methodology Section: se omite si no hay encabezado ni pasos */}
      {(hayEncabezadoMetodologia || c.metodologia.length > 0) && (
        <section className="py-20 bg-background">
          <div className="container mx-auto px-4 lg:px-8">
            <div className="max-w-4xl mx-auto text-center">
              {(c.metodologia_titulo || c.metodologia_destacado) && (
                <h2 className="text-3xl md:text-4xl font-bold mb-6">
                  {c.metodologia_titulo}{" "}
                  {c.metodologia_destacado && <span className="text-gradient">{c.metodologia_destacado}</span>}
                </h2>
              )}
              {c.metodologia_descripcion && (
                <p className="text-lg text-muted-foreground leading-relaxed mb-12 whitespace-pre-line">
                  {c.metodologia_descripcion}
                </p>
              )}
              {c.metodologia.length > 0 && (
                <div className={`grid grid-cols-1 ${COLUMNAS_PASOS[c.metodologia.length]} gap-6`}>
                  {c.metodologia.map((paso, index) => (
                    <Card
                      key={index}
                      className="p-6 hover:shadow-primary transition-all duration-300 hover:-translate-y-2"
                    >
                      <div className="text-4xl font-bold text-primary mb-2">
                        {index + 1}
                      </div>
                      <div className="font-semibold">{paso.titulo}</div>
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

export default QueGestionamos;
