type Featured = { name: string; photo: string; price?: string };
type StoreLandingProps = { featured?: Featured; onRegister: () => void; signedIn: boolean };

const features = [
  { number: '01', icon: '✳', title: 'Encuentra tu estilo', text: 'Explora las prendas del catálogo y elige las que mejor representan a tu equipo, negocio o proyecto.' },
  { number: '02', icon: '◉', title: 'Hazlo a tu manera', text: 'Combina tallas y cantidades, elige colores y comparte tus ideas de personalización con el taller.' },
  { number: '03', icon: '↗', title: 'Sigue cada etapa', text: 'Recibe una oferta para revisar y consulta el estado de tu pedido desde tu cuenta.' },
];

export function StoreLanding({ featured, onRegister, signedIn }: StoreLandingProps) {
  return <div className="landing-page">
    <section className="landing-hero" aria-labelledby="client-title">
      <div className="landing-hero-copy">
        <p className="landing-eyebrow"><span /> PRENDAS QUE HABLAN DE TI</p>
        <h1 id="client-title">Una idea.<br />Muchas formas de <em>llevarla.</em></h1>
        <p className="landing-lead">Prendas para tu equipo, tu emprendimiento o ese proyecto que quieres hacer realidad. En TextilFlow, tu idea empieza con una elección.</p>
        <div className="landing-actions">
          <a className="landing-primary" href="#catalog-title">Explorar las prendas <span aria-hidden="true">↗</span></a>
          <a className="landing-text-link" href="#negocio">Conoce cómo funciona <span aria-hidden="true">↓</span></a>
        </div>
        <div className="landing-hero-note"><span aria-hidden="true">✳</span><p><strong>Tu proyecto, a tu manera</strong><br />Elige prendas, personaliza y solicita una cotización.</p></div>
      </div>
      <div className="landing-art" aria-label={featured ? `Prenda destacada: ${featured.name}` : 'TextilFlow, prendas para tus ideas'}>
        <div className="landing-art-orbit landing-orbit-one" aria-hidden="true" />
        <div className="landing-art-orbit landing-orbit-two" aria-hidden="true" />
        <span className="landing-art-tag"><span /> HECHO PARA TU IDEA</span>
        <div className="landing-art-image">{featured ? <img src={featured.photo} alt={featured.name} width={640} height={640} />
          : <div className="landing-art-fallback" aria-hidden="true">TF<span>✳</span></div>}</div>
        <div className="landing-product-caption"><div><small>{featured ? 'UNA PRENDA PARA EMPEZAR' : 'TEXTILFLOW · EL TALLER'}</small><strong>{featured?.name ?? 'Prendas con propósito'}</strong></div>
          <span>{featured?.price ? `Desde ${featured.price}` : 'Tu idea comienza aquí'} ↗</span></div>
        <div className="landing-float" aria-hidden="true"><span>✳</span><strong>TU IDEA<br />TOMA FORMA</strong></div>
      </div>
      <span className="landing-side-label" aria-hidden="true">TEXTILFLOW / PRENDAS PERSONALIZADAS</span>
    </section>

    <div className="landing-ticker" aria-label="Prendas, personalización y seguimiento"><div><span>PRENDAS PARA TUS IDEAS</span><i>✳</i><span>HECHAS PARA COMPARTIR</span><i>✳</i><span>DE TU IDEA AL TALLER</span><i>✳</i><span>PRENDAS PARA TUS IDEAS</span></div></div>

    <section id="negocio" className="landing-about" tabIndex={-1} aria-labelledby="store-about-title">
      <div className="landing-about-intro"><p className="landing-section-kicker"><span>01 /</span> EL TALLER</p>
        <h2 id="store-about-title">Tu idea merece<br /><em>salir al mundo.</em></h2>
        <p>Un uniforme que une a tu equipo, prendas para tu marca o algo especial para un evento. Cada proyecto empieza con una idea diferente.</p>
        <p>TextilFlow conecta tus ideas con el taller: explora los modelos, cuéntanos lo que necesitas y recibe una cotización para revisar antes de continuar.</p>
        <a href="#catalog-title" className="landing-inline-link">Descubrir el catálogo <span aria-hidden="true">↗</span></a>
      </div>
      <div className="landing-about-panel"><div className="landing-panel-top"><span>EL PUNTO DE PARTIDA</span><span>✳</span></div>
        <div className="landing-panel-symbol" aria-hidden="true">T<span>F</span><i>✳</i></div>
        <p>Ideas que se llevan.<br /><em>Detalles que te representan.</em></p>
        <div className="landing-panel-bottom"><span>DISEÑA TU SELECCIÓN</span><span>01 — 03</span></div>
      </div>
    </section>

    <section className="landing-features" aria-labelledby="landing-features-title">
      <div className="landing-section-heading"><div><p className="landing-section-kicker"><span>02 /</span> PENSADO PARA TI</p>
        <h2 id="landing-features-title">Del primer vistazo<br /><em>a tu pedido.</em></h2></div>
        <p>Todo empieza con una buena idea. Te acompañamos en el camino para convertirla en prendas.</p></div>
      <div className="landing-feature-grid">{features.map(feature => <article key={feature.number} className="landing-feature-card">
        <div className="landing-feature-top"><span>{feature.number} / 03</span><span className="landing-feature-icon" aria-hidden="true">{feature.icon}</span></div>
        <h3>{feature.title}</h3><p>{feature.text}</p></article>)}</div>
    </section>

    <section className="landing-process" aria-labelledby="landing-process-title">
      <div><p className="landing-section-kicker"><span>03 /</span> ASÍ FUNCIONA</p><h2 id="landing-process-title">De la idea<br /><em>al taller.</em></h2><p>Explora a tu ritmo. Crear una selección es el primer paso para contarle al taller lo que necesitas.</p>
        <a className="landing-inline-link" href="#catalog-title">Empezar mi selección <span aria-hidden="true">↗</span></a></div>
      <ol className="landing-process-list"><li><span>01</span><div><strong>Elige y combina</strong><p>Selecciona tus prendas y agrega las tallas, colores y cantidades que necesitas.</p></div></li>
        <li><span>02</span><div><strong>Envíanos tu idea</strong><p>Agrega detalles de personalización y envía tu solicitud de cotización desde tu cuenta.</p></div></li>
        <li><span>03</span><div><strong>Revisa y haz seguimiento</strong><p>Consulta la oferta del taller y, cuando se confirme el pedido, sigue su avance.</p></div></li></ol>
    </section>
    {!signedIn && <section className="landing-account"><div><p className="landing-section-kicker"><span>✳</span> TU ESPACIO TEXTILFLOW</p><h2>Todo comienza<br /><em>con tu idea.</em></h2><p>Crea tu cuenta para enviar tu solicitud, revisar la oferta y consultar tus pedidos en un solo lugar.</p></div>
      <button type="button" onClick={onRegister}>Crear mi cuenta <span aria-hidden="true">↗</span></button></section>}
  </div>;
}

export function StoreContact({ onSelect }: { onSelect: () => void }) {
  const email = import.meta.env.VITE_STORE_CONTACT_EMAIL?.trim();
  const phone = import.meta.env.VITE_STORE_CONTACT_WHATSAPP?.replace(/\D/g, '');
  return <section id="contacto" tabIndex={-1} className="store-contact landing-contact" aria-labelledby="store-contact-title">
    <div><p className="landing-section-kicker"><span>04 /</span> HABLEMOS</p><h2 id="store-contact-title">Cuéntanos lo que<br /><em>tienes en mente.</em></h2>
      <p>¿Tienes dudas sobre tallas, colores, personalización o entrega? Inclúyelas en las notas de tu solicitud para que el taller las revise.</p></div>
    <div className="store-actions">{email && <a className="client-link-button" href={`mailto:${email}`}>Enviar correo</a>}
      {phone && <a className="client-link-button" href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer">WhatsApp</a>}
      <button className="landing-contact-button" onClick={onSelect}>Preparar mi pedido <span aria-hidden="true">↗</span></button></div>
  </section>;
}
