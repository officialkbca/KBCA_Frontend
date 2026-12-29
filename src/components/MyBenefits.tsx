import { TIERS } from '../content/membership';
import type { Benefits, TierId } from '../utils/membership';
import './MyBenefits.css';

interface MemberFlags {
  founding_member?: boolean;
  lifetime_membership?: boolean;
  yearly_membership?: boolean;
  yearly_individual_membership?: boolean;
  membership?: Benefits | null;
}

interface Category {
  membership: string;
  tier: TierId;
  voting: boolean;
}

/** How each kind of membership maps to the 2027 benefit tiers. */
export function benefitCategory(p: MemberFlags): Category | null {
  if (p.founding_member) return { membership: 'Founding Member', tier: 'gold', voting: true };
  if (p.lifetime_membership) return { membership: 'Lifetime Member', tier: 'gold', voting: true };
  const m = p.membership;
  if (m?.source === 'membership' && m.tier) return { membership: m.label || 'Member', tier: m.tier, voting: false };
  if (p.yearly_membership) return { membership: 'Yearly Member', tier: 'silver', voting: false };
  if (p.yearly_individual_membership) return { membership: 'Yearly Individual Member', tier: 'silver', voting: false };
  return null;
}

function PerkGroups({ tier }: { tier: TierId }) {
  const text = TIERS.find((t) => t.id === tier)!;
  return (
    <>
      {text.perks.map(([group, items]) => (
        <div className="mb-group" key={group}>
          <h4>{group}</h4>
          <ul>
            {items.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      ))}
    </>
  );
}

export default function MyBenefits({
  profile,
  onBecomeMember,
}: {
  profile: MemberFlags;
  onBecomeMember: () => void;
}) {
  const category = benefitCategory(profile);

  if (!category) {
    return (
      <div className="mb-empty">
        <p>You are not a KBCA member yet, so there are no benefits to show.</p>
        <button className="btn-primary" onClick={onBecomeMember}>Become a Member</button>
      </div>
    );
  }

  const tier = TIERS.find((t) => t.id === category.tier)!;
  return (
    <div className="mb">
      <div className="mb-summary">
        <span className="mb-label">Your membership</span>
        <span className="mb-value">{category.membership}</span>
        <span className="mb-label">Benefit category</span>
        <span className="mb-value mb-tier">{tier.name} {tier.alt}</span>
      </div>

      {category.voting && (
        <div className="mb-voting">
          <h4>Voting rights</h4>
          <p>As a {category.membership}, you can vote at KBCA General Body Meetings (GBM) and Elections.</p>
        </div>
      )}

      <h3 className="mb-heading">{tier.name} {tier.alt} benefits</h3>
      <PerkGroups tier={category.tier} />

      {category.tier === 'gold' && (
        <>
          <h3 className="mb-heading">Also included: Silver Participate benefits</h3>
          <PerkGroups tier="silver" />
        </>
      )}

      <p className="mb-note">
        Benefits follow the KBCA Membership Policy 2027. <a href="/membership">See the full comparison</a>.
      </p>
    </div>
  );
}
