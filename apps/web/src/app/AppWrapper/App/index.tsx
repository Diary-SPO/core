import { ads } from '@runtime-api'
import {
  Icon28BookSpreadOutline,
  Icon28GraphOutline,
  Icon28HomeOutline,
  Icon28UserCircleOutline
} from '@vkontakte/icons'
import { useInsets } from '@vkontakte/vk-bridge-react'
import {
  useActiveVkuiLocation,
  usePopout,
  useRouteNavigator
} from '@vkontakte/vk-mini-apps-router'
import {
  AppRoot,
  Cell,
  Group,
  Panel,
  PanelHeader,
  Platform,
  SplitCol,
  SplitLayout,
  useAdaptivityConditionalRender,
  usePlatform
} from '@vkontakte/vkui'
import type { FC } from 'react'
import { useEffect, useRef } from 'react'
import { hasAuthData } from '../../../shared'
import {
  MODAL_PAGE_RECOMMEND_APP,
  THEME_CHANGE_EVENT
} from '../../../shared/config'
import type { Pages } from '../../../shared/types.ts'
import {
  ADS_CONFIG_EVENT,
  getAdsMode,
  isAdsDisabledByPromo
} from '../../../shared/utils/ads'
import { ENTERED_PROMO_CODES_EVENT } from '../../../shared/utils/promoCodes'
import { shouldShowRecommendationPrompt } from '../../../shared/utils/recommendationPrompt'
import {
  isSettingsPanel,
  MAIN_SETTINGS,
  VIEW_MARKS,
  VIEW_NOTIFICATIONS,
  VIEW_SCHEDULE,
  VIEW_SETTINGS
} from '../../routes'
import AppUpdateGuardian from './AppUpdateGuardian'
import Epic from './Epic'
import GradeNotificationGuardian from './GradeNotificationGuardian'
import ModalRoot from './ModalRoot'
import SessionGuardian from './SessionGuardian'

const App: FC = () => {
  const routeNavigator = useRouteNavigator()
  const { panel, modal } = useActiveVkuiLocation()
  const { viewWidth } = useAdaptivityConditionalRender()
  const platform = usePlatform()
  const routerPopout = usePopout()
  const vkBridgeInsets = useInsets() || undefined
  const isVKCOM = platform === Platform.VKCOM
  const cookieValue = localStorage.getItem('token')
  const adsUnlockedAtStart = useRef(Boolean(cookieValue))
  const adsAuthLost = useRef(false)

  useEffect(() => {
    const sync = () => {
      const authed = hasAuthData()
      if (!authed && adsUnlockedAtStart.current) adsAuthLost.current = true
      void ads
        .configure({
          mode: getAdsMode(),
          disabled:
            isAdsDisabledByPromo() ||
            !adsUnlockedAtStart.current ||
            adsAuthLost.current ||
            !authed
        })
        .then(() => ads.triggerAppOpen())
        .catch(() => undefined)
    }
    sync()
    window.addEventListener(ADS_CONFIG_EVENT, sync)
    window.addEventListener(ENTERED_PROMO_CODES_EVENT, sync)
    return () => {
      window.removeEventListener(ADS_CONFIG_EVENT, sync)
      window.removeEventListener(ENTERED_PROMO_CODES_EVENT, sync)
    }
  }, [cookieValue])

  useEffect(() => {
    const cssHex = (value: string, fallback: string) => {
      if (!value) return fallback
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1
      const context = canvas.getContext('2d')
      if (!context) return fallback
      context.fillStyle = value
      context.fillRect(0, 0, 1, 1)
      const [red, green, blue] = context.getImageData(0, 0, 1, 1).data
      return (
        '#' +
        [red, green, blue]
          .map((part) => part.toString(16).padStart(2, '0'))
          .join('')
      )
    }
    let frame = 0
    const sync = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const theme =
          document.querySelector(
            '[class*="vkui--vkBase--"], [class*="vkui--vkIOS--"], [class*="vkui--vkCom--"]'
          ) || document.body
        const css = getComputedStyle(theme)
        void ads
          .setAppearance({
            background: cssHex(
              css.getPropertyValue('--vkui--color_header_background').trim(),
              '#ffffff'
            ),
            foreground: cssHex(
              css.getPropertyValue('--vkui--color_text_secondary').trim(),
              '#818c99'
            )
          })
          .catch(() => undefined)
      })
    }
    sync()
    window.addEventListener(THEME_CHANGE_EVENT, sync)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener(THEME_CHANGE_EVENT, sync)
    }
  }, [])

  const recommendationPromptRequested = useRef(false)

  useEffect(() => {
    if (
      !cookieValue ||
      modal ||
      recommendationPromptRequested.current ||
      !shouldShowRecommendationPrompt()
    ) {
      return
    }

    recommendationPromptRequested.current = true
    routeNavigator.showModal(MODAL_PAGE_RECOMMEND_APP)
  }, [cookieValue, modal, routeNavigator])

  const onStoryChange = async (currentView: Pages) => {
    if (hasAuthData()) {
      try {
        await routeNavigator.push(`/${currentView}`)
        return
      } catch (e) {
        console.error(e)
      }
    }

    await routeNavigator.replace('/')
  }

  const modals = <ModalRoot />

  return (
    <AppRoot safeAreaInsets={vkBridgeInsets}>
      <SessionGuardian />
      <AppUpdateGuardian />
      <GradeNotificationGuardian />
      <SplitLayout center header={!isVKCOM && <PanelHeader delimiter='none' />}>
        {viewWidth.tabletPlus && panel !== MAIN_SETTINGS && (
          <SplitCol
            className={viewWidth.tabletPlus.className}
            fixed
            width={280}
            maxWidth={280}
          >
            <Panel>
              {!isVKCOM && <PanelHeader />}
              <Group>
                <Cell
                  onClick={() => onStoryChange(VIEW_SCHEDULE)}
                  hovered={panel === VIEW_SCHEDULE}
                  before={<Icon28HomeOutline />}
                >
                  Главная
                </Cell>
                <Cell
                  onClick={() => onStoryChange(VIEW_MARKS)}
                  hovered={panel === VIEW_MARKS}
                  before={<Icon28GraphOutline />}
                >
                  Успеваемость
                </Cell>
                <Cell
                  onClick={() => onStoryChange(VIEW_NOTIFICATIONS)}
                  hovered={panel === VIEW_NOTIFICATIONS}
                  before={<Icon28BookSpreadOutline />}
                >
                  Объявления
                </Cell>
                <Cell
                  onClick={() => onStoryChange(VIEW_SETTINGS)}
                  hovered={isSettingsPanel(panel)}
                  before={<Icon28UserCircleOutline />}
                >
                  Профиль
                </Cell>
              </Group>
            </Panel>
          </SplitCol>
        )}
        <SplitCol width='100%' maxWidth='700px' stretchedOnMobile autoSpaced>
          <Epic onStoryChange={onStoryChange} />
        </SplitCol>
        {routerPopout}
        {modals}
      </SplitLayout>
    </AppRoot>
  )
}

export default App
