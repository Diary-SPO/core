import {
  Button,
  Card,
  CardGrid,
  Div,
  FormItem,
  Group,
  Header,
  Input,
  Panel,
  Subhead,
  Text
} from '@vkontakte/vkui'
import { type FC, useState } from 'react'
import { PanelHeaderWithBack } from '../../../shared'
import { useSnackbar } from '../../../shared/hooks'
import {
  enterPromoCode,
  getActivePromoCodes,
  type PromoCode,
  removePromoCode
} from '../../../shared/utils/promoCodes'
import type { Props } from '../../types.ts'
import './index.css'

const AdsSettings: FC<Props> = ({ id }) => {
  const [code, setCode] = useState('')
  const [activeCodes, setActiveCodes] =
    useState<PromoCode[]>(getActivePromoCodes)
  const [snackbar, showSnackbar] = useSnackbar()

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
