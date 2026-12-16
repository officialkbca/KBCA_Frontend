import useScrollReveal from '../hooks/useScrollReveal';
import './CollectiveLeadership.css';

export default function CollectiveLeadership() {
  const { refs, isVisible } = useScrollReveal(4);
  const reveal = (index: number) => `reveal ${isVisible[index] ? 'visible' : ''}`;

  return (
    <section className="collective" id="collective-leadership">
      <div className="container collective-inner">

        <div className={`collective-head ${reveal(0)}`} ref={refs[0]}>
          <h2>
            A New Chapter in <em>Collective Leadership</em>
          </h2>
          <p className="collective-motto">
            <span>No Hierarchy.</span>{' '}
            <span>No Individual Above the Institution.</span>{' '}
            <span>One Team.</span>{' '}
            <span>One Vision.</span>
          </p>
        </div>

        <div className={`collective-body ${reveal(1)}`} ref={refs[1]}>
          <p>
            Kondapur Bengali Cultural Association (KBCA) embraces a progressive
            philosophy of collective leadership, built on a simple yet powerful
            principle: there is no hierarchy within the Executive Committee. Every
            member stands on equal footing, equally empowered, equally valued and
            equally responsible for the institution's journey.
          </p>
          <p>
            We believe that an organisation becomes truly strong not when authority
            is concentrated in a few hands, but when every individual is encouraged
            to lead, contribute, take ownership and make a difference.
          </p>
          <p>
            KBCA aspires to set a new benchmark for Bengali community organisations
            in Hyderabad—where leadership is shared, decisions are driven by
            collective wisdom, responsibilities are embraced together, and every
            voice matters.
          </p>
          <p>
            Here, titles do not define importance. Designations do not determine
            influence. Every Executive Committee member is an equal stakeholder in
            shaping KBCA's vision, culture, decisions and future.
          </p>
        </div>

        <div className={reveal(2)} ref={refs[2]}>
          <p className="collective-quote">
            We are not a collection of positions; we are a collective of people
            united by a purpose. We may take up different responsibilities, lead
            different initiatives and contribute in different ways, but we move
            forward as one team.
          </p>
          <div className="collective-body">
            <p>
              This is more than an organisational resolution. It is a statement of
              our values and the culture we want to build.
            </p>
            <p>
              Because KBCA belongs to everyone who builds it. Leadership is shared.
              Responsibility is collective. Success belongs to all.
            </p>
          </div>
        </div>

        <div className={`collective-close ${reveal(3)}`} ref={refs[3]}>
          <p className="collective-goal">
            <span>One Association.</span>{' '}
            <span>Equal Voices.</span>{' '}
            <span>Shared Leadership.</span>{' '}
            <span>One Common Goal.</span>
          </p>
          <p className="collective-org">Kondapur Bengali Cultural Association (KBCA)</p>
          <p className="collective-bengali" lang="bn">একতা. সংস্কৃতি. সৌহার্দ্য.</p>
          <p className="collective-values">Unity. Culture. Harmony.</p>
        </div>

      </div>
    </section>
  );
}
