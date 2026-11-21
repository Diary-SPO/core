import {
  useActiveVkuiLocation,
  useRouteNavigator
} from '@vkontakte/vk-mini-apps-router'
import {
  useAdaptivityConditionalRender,
  View,
  Epic as VKUIEpic
} from '@vkontakte/vkui'
import { type FC, lazy, type ReactElement, useRef } from 'react'
import LoginForm from '../../../../pages/LoginForm'
import Schedule from '../../../../pages/Schedule/Schedule.tsx'
import { Suspense } from '../../../../shared'
import type { Pages } from '../../../../shared/types.ts'
import {
  MAIN_SETTINGS,
  VIEW_MARKS,
  VIEW_NOTIFICATIONS,
  VIEW_SCHEDULE,
  VIEW_SETTINGS,
  VIEW_SETTINGS_ABOUT,
  VIEW_SETTINGS_ACCOUNT,
  VIEW_SETTINGS_ADS,
  VIEW_SETTINGS_APP,
  VIEW_SETTINGS_APPEARANCE,
  VIEW_SETTINGS_DEVELOPER,
  VIEW_SETTINGS_HELP,
  VIEW_SETTINGS_NOTIFICATIONS
} from '../../../routes'
import Tabbar from './Tabbar'

interface IEpic {
  onStoryChange: (current: Pages) => void
}

const Achievements = lazy(() => import('../../../../pages/Achievements'))
const Notifications = lazy(() => import('../../../../pages/Notifications.tsx'))
const Settings = lazy(() => import('../../../../pages/Settings'))
const AppSettings = lazy(() => import('../../../../pages/Settings/AppSettings'))
const AppearanceSettings = lazy(
  () => import('../../../../pages/Settings/Appearance')
)
const AdsSettings = lazy(() => import('../../../../pages/Settings/Ads'))
const NotificationsSettings = lazy(
  () => import('../../../../pages/Settings/Notifications')
)
const AccountSettings = lazy(() => import('../../../../pages/Settings/Account'))
const HelpSettings = lazy(() => import('../../../../pages/Settings/Help'))
const AboutSettings = lazy(() => import('../../../../pages/Settings/About'))
const DeveloperSettings = lazy(
  () => import('../../../../pages/Settings/Developer')
)

const Epic: FC<IEpic> = ({ onStoryChange }) => {
  const { view: activeView, panel } = useActiveVkuiLocation()
  const { viewWidth } = useAdaptivityConditionalRender()
  const { panel: activePanel, panelsHistory } = useActiveVkuiLocation()
  const routeNavigator = useRouteNavigator()

  const panelId = activePanel ?? VIEW_SCHEDULE
  const seenRef = useRef(new Set<string>())
  seenRef.current.add(panelId)
  for (const id of panelsHistory) seenRef.current.add(id)
  const show = (id: string) => seenRef.current.has(id)

  const panels: ReactElement[] = []
  if (show(MAIN_SETTINGS)) {
    panels.push(<LoginForm key={MAIN_SETTINGS} id={MAIN_SETTINGS} />)
  }
  if (show(VIEW_SCHEDULE)) {
    panels.push(<Schedule key={VIEW_SCHEDULE} id={VIEW_SCHEDULE} />)
  }
  if (show(VIEW_MARKS)) {
    panels.push(
      <Suspense key={VIEW_MARKS} id={VIEW_MARKS}>
        <Achievements id={VIEW_MARKS} />
      </Suspense>
    )
  }
  if (show(VIEW_NOTIFICATIONS)) {
    panels.push(
      <Suspense key={VIEW_NOTIFICATIONS} id={VIEW_NOTIFICATIONS}>
        <Notifications id={VIEW_NOTIFICATIONS} />
      </Suspense>
    )
  }
  if (show(VIEW_SETTINGS)) {
    panels.push(
      <Suspense key={VIEW_SETTINGS} id={VIEW_SETTINGS}>
        <Settings id={VIEW_SETTINGS} />
      </Suspense>
    )
  }
  if (show(VIEW_SETTINGS_APP)) {
    panels.push(
      <Suspense key={VIEW_SETTINGS_APP} id={VIEW_SETTINGS_APP}>
        <AppSettings id={VIEW_SETTINGS_APP} />
      </Suspense>
    )
  }
  if (show(VIEW_SETTINGS_APPEARANCE)) {
    panels.push(
      <Suspense key={VIEW_SETTINGS_APPEARANCE} id={VIEW_SETTINGS_APPEARANCE}>
        <AppearanceSettings id={VIEW_SETTINGS_APPEARANCE} />
      </Suspense>
    )
  }
  if (show(VIEW_SETTINGS_ADS)) {
    panels.push(
      <Suspense key={VIEW_SETTINGS_ADS} id={VIEW_SETTINGS_ADS}>
        <AdsSettings id={VIEW_SETTINGS_ADS} />
      </Suspense>
    )
  }
  if (show(VIEW_SETTINGS_NOTIFICATIONS)) {
    panels.push(
      <Suspense
        key={VIEW_SETTINGS_NOTIFICATIONS}
        id={VIEW_SETTINGS_NOTIFICATIONS}
      >
        <NotificationsSettings id={VIEW_SETTINGS_NOTIFICATIONS} />
      </Suspense>
    )
  }
  if (show(VIEW_SETTINGS_ACCOUNT)) {
    panels.push(
      <Suspense key={VIEW_SETTINGS_ACCOUNT} id={VIEW_SETTINGS_ACCOUNT}>
        <AccountSettings id={VIEW_SETTINGS_ACCOUNT} />
      </Suspense>
    )
  }
  if (show(VIEW_SETTINGS_HELP)) {
    panels.push(
      <Suspense key={VIEW_SETTINGS_HELP} id={VIEW_SETTINGS_HELP}>
        <HelpSettings id={VIEW_SETTINGS_HELP} />
      </Suspense>
    )
  }
  if (show(VIEW_SETTINGS_ABOUT)) {
    panels.push(
      <Suspense key={VIEW_SETTINGS_ABOUT} id={VIEW_SETTINGS_ABOUT}>
        <AboutSettings id={VIEW_SETTINGS_ABOUT} />
      </Suspense>
    )
  }
  if (show(VIEW_SETTINGS_DEVELOPER)) {
    panels.push(
      <Suspense key={VIEW_SETTINGS_DEVELOPER} id={VIEW_SETTINGS_DEVELOPER}>
        <DeveloperSettings id={VIEW_SETTINGS_DEVELOPER} />
      </Suspense>
    )
  }

  return (
    <VKUIEpic
      activeStory={activeView ?? VIEW_SCHEDULE}
      tabbar={
        viewWidth.tabletMinus && (
          <Tabbar onStoryChange={onStoryChange} activePanel={panel} />
        )
      }
    >
      <View
        id={VIEW_SCHEDULE}
        history={panelsHistory}
        activePanel={panelId}
        onSwipeBack={() => routeNavigator.back()}
      >
        {panels}
      </View>
    </VKUIEpic>
  )
}

export default Epic
