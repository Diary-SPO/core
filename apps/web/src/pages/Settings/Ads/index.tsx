import {
  Button,
  Card,
  CardGrid,
  Div,
  FormItem,
  Group,
  Header,
  Input,
  NativeSelect,
  Panel,
  Subhead,
  Text
} from '@vkontakte/vkui'
import { type ChangeEvent, type FC, useState } from 'react'
import { PanelHeaderWithBack } from '../../../shared'
import type { AdsMode } from '../../../shared/api/runtime/types'
import { useSnackbar } from '../../../shared/hooks'
import {
  ADS_MODE_LABELS,
  getAdsMode,
  isAdsDisabledByPromo,
  setAdsMode
} from '../../../shared/utils/ads'
import {
  enterPromoCode,
  getActivePromoCodes,
  type PromoCode,
  removePromoCode
} from '../../../shared/utils/promoCodes'
import type { Props } from '../../types.ts'
import './index.css'

const AdsSettings: FC<Props> = ({ id }) => {
  const [mode, setMode] = useState<AdsMode>(getAdsMode)
  const [code, setCode] = useState('')
  const [activeCodes, setActiveCodes] =
    useState<PromoCode[]>(getActivePromoCodes)
  const [snackbar, showSnackbar] = useSnackbar()

  const handleModeChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.currentTarget.value as AdsMode
    setMode(next)
    setAdsMode(next)
    if (isAdsDisabledByPromo()) {
      showSnackbar({ title: 'Реклама отключена промокодом' })
    }
  }

  const handleCodeSubmit = () => {
    const result = enterPromoCode(code)
    if (result === 'invalid') {
      showSnackbar({ title: 'Промокод не найден' })
      return
    }
    if (result === 'duplicate') {
      showSnackbar({ title: 'Промокод уже активирован' })
      return
    }
    setCode('')
    setActiveCodes(getActivePromoCodes())
    showSnackbar({ title: 'Промокод активирован' })
  }

  const handleRemove = (promo: PromoCode) => {
    removePromoCode(promo.code)
    setActiveCodes(getActivePromoCodes())
    showSnackbar({ title: 'Промокод отключён' })
  }

  return (
    <Panel nav={id}>
      <PanelHeaderWithBack title='Реклама' />

      <Group header={<Header size='s'>Формат</Header>}>
        <FormItem top='Как показывать рекламу'>
          <NativeSelect value={mode} onChange={handleModeChange}>
            {(Object.keys(ADS_MODE_LABELS) as AdsMode[]).map((value) => (
              <option key={value} value={value}>
                {ADS_MODE_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
        </FormItem>
      </Group>

      <Group header={<Header size='s'>Промокод</Header>}>
        <FormItem top='Введите промокод'>
          <div className='adsSettings__promo'>
            <Input
              value={code}
              onChange={(event) => setCode(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleCodeSubmit()
              }}
            />
            <Button
              className='adsSettings__promoButton'
              size='m'
              appearance='primary'
              disabled={code.trim().length === 0}
              onClick={handleCodeSubmit}
            >
              Применить
            </Button>
          </div>
        </FormItem>
      </Group>

      {activeCodes.length > 0 && (
        <Group header={<Header size='s'>Активированные</Header>}>
          <CardGrid size='l'>
            {activeCodes.map((promo) => (
              <Card key={promo.code} mode='shadow'>
                <Div className='adsSettings__card'>
                  <div className='adsSettings__cardText'>
                    <Subhead weight='2'>{promo.name}</Subhead>
                    <Text>{promo.description}</Text>
                  </div>
                  <Button
                    className='adsSettings__cardButton'
                    size='m'
                    appearance='secondary'
                    onClick={() => handleRemove(promo)}
                  >
                    Сбросить
                  </Button>
                </Div>
              </Card>
            ))}
          </CardGrid>
        </Group>
      )}
      {snackbar}
    </Panel>
  )
}

export default AdsSettings
