import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/button.tsx'
import { Card } from '../../components/ui/card.tsx'
import { WorkspaceIcon } from '../../dashboard/components/DashboardNavigation.tsx'
import type { GearCategory, GearLure, GearReel, GearRod, GearSetup } from '../api/gearTypes.ts'
import type { GearInventoryState } from '../hooks/useGearInventory.ts'
import { formatLureSpec, formatRodSpec, gearTopSpeciesName } from '../lib/gearPresentation.ts'
import { GearCategoryIcon } from './GearIcons.tsx'
import { GearItemDialog, type GearItemDialogTarget } from './GearItemDialog.tsx'
import { GearSetupDialog } from './GearSetupDialog.tsx'
import '../gear.css'

type GearDialogState =
  | { kind: 'closed' }
  | { kind: 'item'; target: GearItemDialogTarget }
  | { kind: 'setup'; setup?: GearSetup }

// `#gear` 四區塊裝備工作台：主力與出釣套裝置頂，下方依序管理釣竿、捲線器與路亞獨立清單。
export function GearWorkspace(props: {
  apiBaseUrl: string
  inventory: GearInventoryState
  onGearChange: () => void
  onUnauthorized: () => void
}) {
  const { t, i18n } = useTranslation()
  const [dialog, setDialog] = useState<GearDialogState>({ kind: 'closed' })
  const locale = i18n.language
  const data = props.inventory.data
  const rods = data?.items.rods ?? []
  const reels = data?.items.reels ?? []
  const lures = data?.items.lures ?? []
  const setups = data?.setups ?? []

  const rodTypeLabels = {
    spinning: t('gear.rodTypes.spinning'),
    casting: t('gear.rodTypes.casting'),
  }

  function handleSaved() {
    setDialog({ kind: 'closed' })
    props.inventory.refresh()
    props.onGearChange()
  }

  function openAddItem(category: GearCategory) {
    if (category === 'rod') setDialog({ kind: 'item', target: { category: 'rod' } })
    else if (category === 'reel') setDialog({ kind: 'item', target: { category: 'reel' } })
    else setDialog({ kind: 'item', target: { category: 'lure' } })
  }

  function renderCategorySection<T extends GearRod | GearReel | GearLure>(
    category: GearCategory,
    list: T[],
    getSpecLabel: (item: T) => string,
    onEdit: (item: T) => void,
  ) {
    const headingId = `gear-section-${category}`
    return (
      <section key={category} className="gear-section" aria-labelledby={headingId}>
        <div className="gear-section-head">
          <div className="gear-section-title">
            <span className={`gear-cat-badge cat-${category}`}>
              <GearCategoryIcon category={category} />
            </span>
            <h2 id={headingId}>{t(`gear.categories.${category}`)}</h2>
            <span className="gear-count-pill">{list.length}</span>
          </div>
          <button
            type="button"
            className="gear-add-mini"
            onClick={() => openAddItem(category)}
          >
            + {t('gear.actions.add')}
          </button>
        </div>

        {list.length === 0 ? (
          <button
            type="button"
            className="gear-empty-tile"
            onClick={() => openAddItem(category)}
          >
            + {t('gear.actions.addCategory', { category: t(`gear.categories.${category}`) })}
          </button>
        ) : (
          <div className="gear-items-grid">
            {list.map(item => {
              const topSpecies = gearTopSpeciesName(item.top_species, locale)
              return (
                <button
                  type="button"
                  key={item.id}
                  className="gear-item-tile"
                  onClick={() => onEdit(item)}
                >
                  <div className="gear-tile-top">
                    <span className={`gear-cat-badge cat-${category}`}>
                      <GearCategoryIcon category={category} />
                    </span>
                    <span className="gear-tile-spec">{getSpecLabel(item)}</span>
                    <span className="gear-tile-chev" aria-hidden="true">›</span>
                  </div>
                  <div className="gear-tile-body">
                    <strong className="gear-tile-model">{item.name}</strong>
                    <span className="gear-tile-brand">{item.brand || '—'}</span>
                  </div>
                  <div className="gear-tile-stats">
                    <span className="gear-stat-count">
                      <strong>{item.catch_count}</strong> {t('gear.stats.unit')}
                    </span>
                    {topSpecies && (
                      <span className="gear-stat-top">
                        {t('gear.stats.topSpecies', { species: topSpecies })}
                      </span>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </section>
    )
  }

  return (
    <section className="gear-workspace" aria-label={t('v22.nav.gear')}>
      <div className="workspace-header">
        <div className="workspace-header-title">
          <h1>{t('v22.nav.gear')}</h1>
          <span className="private-pill">
            <WorkspaceIcon name="lock" />
            {t('v22.private')}
          </span>
        </div>
        <Button type="button" onClick={() => setDialog({ kind: 'setup' })}>
          + {t('gear.actions.createSetup')}
        </Button>
      </div>

      {props.inventory.status === 'loading' && !data ? (
        <p className="workspace-status" role="status">{t('gear.loading')}</p>
      ) : props.inventory.status === 'error' && !data ? (
        <div className="workspace-empty" role="alert">
          <p>{t('gear.loadFailed')}</p>
          <Button variant="outline" onClick={props.inventory.refresh}>{t('catchLogs.retry')}</Button>
        </div>
      ) : (
        <div className="gear-sections-stack">
          <section className="gear-section" aria-labelledby="gear-setups-heading">
            <div className="gear-section-head">
              <div className="gear-section-title">
                <h2 id="gear-setups-heading">{t('gear.sections.setups')}</h2>
                <span className="gear-count-pill">{setups.length}</span>
              </div>
            </div>

            {setups.length === 0 ? (
              <button
                type="button"
                className="gear-empty-tile"
                onClick={() => setDialog({ kind: 'setup' })}
              >
                + {t('gear.actions.createSetup')}
              </button>
            ) : (
              <div className="gear-setups-grid">
                {setups.map(setup => {
                  const topSpecies = gearTopSpeciesName(setup.top_species, locale)
                  return (
                    <Card
                      asChild
                      key={setup.id}
                      className={`gear-setup-card${setup.is_primary ? ' is-primary' : ''}`}
                    >
                      <article>
                        <div className="gear-setup-head">
                          <div className="gear-setup-title-wrap">
                            <h3>{setup.name}</h3>
                            {setup.is_primary && (
                              <span className="gear-primary-badge">{t('gear.badges.primary')}</span>
                            )}
                          </div>
                          <button
                            type="button"
                            className="gear-setup-edit-btn"
                            aria-label={`${t('gear.actions.edit')} ${setup.name}`}
                            onClick={() => setDialog({ kind: 'setup', setup })}
                          >
                            <span>{t('gear.actions.edit')}</span>
                            <span aria-hidden="true">›</span>
                          </button>
                        </div>

                        <div className="setup-slots-grid">
                          <div className="setup-slot-tile">
                            <div className="setup-slot-head">
                              <span className="gear-cat-badge cat-rod"><GearCategoryIcon category="rod" /></span>
                              <span className="setup-slot-cat">{t('gear.categories.rod')}</span>
                            </div>
                            <strong className="setup-slot-model">{setup.rod?.name ?? '—'}</strong>
                            <span className="setup-slot-brand">{setup.rod?.brand ?? '—'}</span>
                          </div>

                          <div className="setup-slot-tile">
                            <div className="setup-slot-head">
                              <span className="gear-cat-badge cat-reel"><GearCategoryIcon category="reel" /></span>
                              <span className="setup-slot-cat">{t('gear.categories.reel')}</span>
                            </div>
                            <strong className="setup-slot-model">{setup.reel?.name ?? '—'}</strong>
                            <span className="setup-slot-brand">{setup.reel?.brand ?? '—'}</span>
                          </div>

                          <div className={`setup-slot-tile${setup.lure ? '' : ' is-empty'}`}>
                            <div className="setup-slot-head">
                              <span className="gear-cat-badge cat-lure"><GearCategoryIcon category="lure" /></span>
                              <span className="setup-slot-cat">{t('gear.categories.lure')}</span>
                            </div>
                            {setup.lure ? (
                              <>
                                <strong className="setup-slot-model">{setup.lure.name}</strong>
                                <span className="setup-slot-brand">{setup.lure.brand ?? '—'}</span>
                              </>
                            ) : (
                              <span className="setup-slot-empty-label">{t('gear.fields.noLure')}</span>
                            )}
                          </div>
                        </div>

                        <div className="gear-setup-foot">
                          <div className="gear-setup-stat-inline">
                            <span className="gear-stat-count">
                              <strong>{setup.catch_count}</strong> {t('gear.stats.unit')}
                            </span>
                            {topSpecies && (
                              <>
                                <span className="gear-stat-dot" aria-hidden="true">·</span>
                                <span className="gear-stat-top">
                                  {t('gear.stats.topSpecies', { species: topSpecies })}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </article>
                    </Card>
                  )
                })}
              </div>
            )}
          </section>

          {renderCategorySection(
            'rod',
            rods,
            item => formatRodSpec(item, rodTypeLabels),
            item => setDialog({ kind: 'item', target: { category: 'rod', item } }),
          )}
          {renderCategorySection(
            'reel',
            reels,
            item => item.spec || t('gear.categories.reel'),
            item => setDialog({ kind: 'item', target: { category: 'reel', item } }),
          )}
          {renderCategorySection(
            'lure',
            lures,
            item => formatLureSpec(item, t('gear.categories.lure')),
            item => setDialog({ kind: 'item', target: { category: 'lure', item } }),
          )}
        </div>
      )}

      {dialog.kind === 'item' && (
        <GearItemDialog
          apiBaseUrl={props.apiBaseUrl}
          target={dialog.target}
          onUnauthorized={props.onUnauthorized}
          onSaved={handleSaved}
          onClose={() => setDialog({ kind: 'closed' })}
        />
      )}

      {dialog.kind === 'setup' && (
        <GearSetupDialog
          apiBaseUrl={props.apiBaseUrl}
          setup={dialog.setup}
          rods={rods}
          reels={reels}
          lures={lures}
          onQuickAddItem={openAddItem}
          onUnauthorized={props.onUnauthorized}
          onSaved={handleSaved}
          onClose={() => setDialog({ kind: 'closed' })}
        />
      )}
    </section>
  )
}
