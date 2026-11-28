import { useRouteNavigator } from '@vkontakte/vk-mini-apps-router'
import { Div, ModalPage, ModalPageHeader } from '@vkontakte/vkui'
import { type FC, useState } from 'react'

import AppIconGrid from '../../../../../../pages/Settings/Appearance/AppIconGrid'
import {
  getProfileAvatarId,
  getProfileAvatarOptions,
  setProfileAvatarId
} from '../../../../../../pages/Settings/shared/profileAvatar'

interface ProfileAvatarModalProps {
  id: string
}

const ProfileAvatarModal: FC<ProfileAvatarModalProps> = ({ id }) => {
  const routeNavigator = useRouteNavigator()
  const [avatarId, setAvatarId] = useState(getProfileAvatarId)
  const options = getProfileAvatarOptions()

  const onChange = (next: string) => {
    const saved = setProfileAvatarId(next)
    setAvatarId(saved)
    void routeNavigator.hideModal()
  }

  return (
    <ModalPage id={id} size={500} settlingHeight={80} dynamicContentHeight>
      <ModalPageHeader>Аватар профиля</ModalPageHeader>
      <Div>
        <AppIconGrid options={options} value={avatarId} onChange={onChange} />
      </Div>
    </ModalPage>
  )
}

export default ProfileAvatarModal
