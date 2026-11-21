import { ads } from '@runtime-api'
import {
  Button,
  FormItem,
  Group,
  Header,
  Input,
  NativeSelect,
  Panel,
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
  getEnteredPromoCodes
} from '../../../shared/utils/promoCodes'
import type { Props } from '../../types.ts'
import './index.css'

const MODE_DESCRIPTIONS: Record<AdsMode, string> = {
  appOpen:
    'Объявление показывается один раз в сутки, когда вы открываете приложение. Остальное время рекламы нет.',
  banner:
    'Небольшой баннер закреплён над содержимым экрана. Если объявлений нет, он скрывается и появляется снова, когда они приходят.'
}

const AdsSettings: FC<Props> = ({ id }) => {
  const [mode, setMode] = useState<AdsMode>(getAdsMode)
  const [code, setCode] = useState('')
  const [promoActive, setPromoActive] = useState(isAdsDisabledByPromo)
  const [enteredCodes, setEnteredCodes] = useState(getEnteredPromoCodes)
  const [, showSnackbar] = useSnackbar()

  const handleModeChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.currentTarget.value as AdsMode
    setMode(next)
    setAdsMode(next)
  }

  const handleCodeSubmit = () => {
    const result = enterPromoCode(code)
    if (result === 'invalid') {
      showSnackbar({ title: 'Такого промокода нет' })
      return
    }
    if (result === 'duplicate') {
      showSnackbar({ title: 'Этот промокод уже введён' })
      return
    }
    setCode('')
    setPromoActive(isAdsDisabledByPromo())
    setEnteredCodes(getEnteredPromoCodes())
    showSnackbar({ title: 'Промокод применён' })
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
        <FormItem>
          <Text>{MODE_DESCRIPTIONS[mode]}</Text>
        </FormItem>
        {promoActive && (
          <FormItem>
            <Text>Сейчас реклама полностью отключена промокодом.</Text>
          </FormItem>
        )}
      </Group>

      <Group header={<Header size='s'>Промокод</Header>}>
        <FormItem
          top='Введите промокод'
          bottom='Промокод действует, пока остаётся в списке кодов приложения.'
        >
          <div className='adsSettings__promo'>
            <Input
              value={code}
              onChange={(event) => setCode(event.currentTarget.value)}
              placeholder='Например, NOADS'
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
        {enteredCodes.length > 0 && (
          <FormItem top='Введённые коды'>
            <Text>Введены: {enteredCodes.join(', ')}</Text>
          </FormItem>
        )}
        {!ads.supported && (
          <FormItem>
            <Text>Настройки сохраняются, но в веб-версии рекламы нет.</Text>
          </FormItem>
        )}
      </Group>
    </Panel>
  )
}

export default AdsSettings
