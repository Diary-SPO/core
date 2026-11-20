import {
  Icon28ChevronRightOutline,
  Icon28SchoolOutline
} from '@vkontakte/icons'
import { useRouteNavigator } from '@vkontakte/vk-mini-apps-router'
import {
  Avatar,
  Gradient,
  Group,
  Header,
  SimpleCell,
  Text,
  Title
} from '@vkontakte/vkui'
import { type FC, useEffect, useState } from 'react'
import {
  MODAL_PAGE_ORGANIZATION,
  MODAL_PAGE_PROFILE_AVATAR
} from '../../../shared/config'
import { ProfileSkeleton } from '../../../shared/ui'
import {
  getProfileAvatarSrc,
  PROFILE_AVATAR_CHANGE_EVENT
} from '../shared/profileAvatar'

import './index.css'

interface UserData {
  city: string
  group: string
  name: string
  org: string
}

const emptyUser: UserData = {
  name: '',
  org: '',
  city: '',
  group: ''
}

const ProfileHeader: FC = () => {
  const routeNavigator = useRouteNavigator()
  const [isLoading, setIsLoading] = useState(true)
  const [userData, setUserData] = useState<UserData>(emptyUser)
  const [avatarSrc, setAvatarSrc] = useState(getProfileAvatarSrc)

  useEffect(() => {
    try {
      const localData = localStorage.getItem('data')
      if (localData) {
        const parsed = JSON.parse(localData) as UserData
        setUserData({
          name: parsed.name || '',
          org: parsed.org || '',
          city: parsed.city || '',
          group: parsed.group || ''
        })
      }
    } catch {
      setUserData(emptyUser)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    const onAvatarChange = () => setAvatarSrc(getProfileAvatarSrc())
    window.addEventListener(PROFILE_AVATAR_CHANGE_EVENT, onAvatarChange)
    return () =>
      window.removeEventListener(PROFILE_AVATAR_CHANGE_EVENT, onAvatarChange)
  }, [])

  if (isLoading) {
    return <ProfileSkeleton />
  }

  return (
    <Group mode='plain'>
      <Gradient mode='tint' className='profileHeader__Wrapper'>
        <button
          type='button'
          className='profileHeader__AvatarButton'
          aria-label='Сменить аватар'
          onClick={() =>
            void routeNavigator.showModal(MODAL_PAGE_PROFILE_AVATAR)
          }
        >
          <Avatar size={96} src={avatarSrc} />
        </button>
        <Title
          className='profileHeader__Title'
          level='2'
          weight='2'
          Component='h2'
        >
          {userData.name || 'Студент'}
        </Title>
        <Text className='profileHeader__Text'>
          {userData.group ? `Студент (${userData.group})` : 'Студент'}
        </Text>
      </Gradient>
      {(userData.org || userData.city) && (
        <Group
          mode='plain'
          header={<Header size='s'>Учебное заведение</Header>}
        >
          <SimpleCell
            multiline
            before={<Icon28SchoolOutline />}
            after={<Icon28ChevronRightOutline />}
            subtitle={userData.city || undefined}
            onClick={() =>
              void routeNavigator.showModal(MODAL_PAGE_ORGANIZATION)
            }
          >
            {userData.org || userData.city}
          </SimpleCell>
        </Group>
      )}
    </Group>
  )
}

export default ProfileHeader
