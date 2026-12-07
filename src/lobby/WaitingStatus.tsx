// SPDX-License-Identifier: GPL-3.0-or-later
// The own waiting game (open-games) with its cancel button.

import { useTranslation } from 'react-i18next';

import type { Offer } from './protocol';

export function WaitingStatus({ offer, onCancel }: { offer: Offer; onCancel: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="waiting" role="status" data-testid="own-offer">
      <span>
        {t('lobby.ownOffer', {
          control: offer.control,
          color: t(`lobby.ownColor.${offer.color}`),
          access: t(`lobby.ownAccess.${offer.access}`),
        })}
      </span>
      <button type="button" className="secondary inverse" data-testid="cancel-offer" onClick={onCancel}>
        {t('lobby.cancel')}
      </button>
    </div>
  );
}
