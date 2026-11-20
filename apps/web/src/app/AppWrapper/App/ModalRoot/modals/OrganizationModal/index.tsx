import { useActiveVkuiLocation } from '@vkontakte/vk-mini-apps-router'
import {
  Group,
  Header,
  InfoRow,
  Link,
  ModalPage,
  ModalPageHeader,
  Placeholder,
  SimpleCell,
  Skeleton
} from '@vkontakte/vkui'
import { type FC, type ReactNode, useEffect, useState } from 'react'
import { isApiError } from '../../../../../../shared'
import { getOrganization } from '../../../../../../shared/api'
import type { OrganizationInfo } from '../../../../../../shared/api/runtime/types'

interface OrganizationModalProps {
  id: string
}

const Row = ({ header, children }: { header: string; children: ReactNode }) => {
  if (!children) return null
  return (
    <SimpleCell multiline>
      <InfoRow header={header}>{children}</InfoRow>
    </SimpleCell>
  )
}

const siteHref = (site: string): string =>
  /^https?:\/\//i.test(site) ? site : `https://${site}`

const OrganizationModal: FC<OrganizationModalProps> = ({ id }) => {
  const { modal: activeModal } = useActiveVkuiLocation()
  const [organization, setOrganization] = useState<OrganizationInfo | null>(
    null
  )
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (activeModal !== id) return

    let cancelled = false
    setLoading(true)
    setFailed(false)

    void getOrganization()
      .then((response) => {
        if (cancelled) return
        if (isApiError(response) || !response.data) {
          setOrganization(null)
          setFailed(true)
          return
        }
        setOrganization(response.data)
      })
      .catch(() => {
        if (cancelled) return
        setOrganization(null)
        setFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [activeModal, id])

  return (
    <ModalPage id={id} size={500} dynamicContentHeight>
      <ModalPageHeader>Учебное заведение</ModalPageHeader>

      {loading && (
        <Group>
          <SimpleCell>
            <Skeleton width='70%' height={18} />
          </SimpleCell>
          <SimpleCell>
            <Skeleton width='90%' height={40} />
          </SimpleCell>
          <SimpleCell>
            <Skeleton width='60%' height={40} />
          </SimpleCell>
        </Group>
      )}

      {!loading && failed && (
        <Placeholder>Не удалось загрузить данные организации</Placeholder>
      )}

      {!loading && organization && (
        <>
          <Group header={<Header size='s'>Основное</Header>}>
            <Row header='Название'>{organization.name}</Row>
            <Row header='Краткое название'>{organization.shortName}</Row>
            <Row header='Аббревиатура'>{organization.abbreviation}</Row>
            <Row header='Регион'>{organization.region}</Row>
            <Row header='Населённый пункт'>{organization.settlement}</Row>
          </Group>

          <Group header={<Header size='s'>Контакты</Header>}>
            <Row header='Телефон'>
              {organization.phone ? (
                <Link href={`tel:${organization.phone}`}>
                  {organization.phone}
                </Link>
              ) : null}
            </Row>
            <Row header='Факс'>{organization.fax}</Row>
            <Row header='Email'>
              {organization.email ? (
                <Link href={`mailto:${organization.email}`}>
                  {organization.email}
                </Link>
              ) : null}
            </Row>
            <Row header='Сайт'>
              {organization.site ? (
                <Link href={siteHref(organization.site)} target='_blank'>
                  {organization.site}
                </Link>
              ) : null}
            </Row>
          </Group>

          <Group header={<Header size='s'>Адреса</Header>}>
            <Row header='Почтовый'>{organization.mailAddress}</Row>
            <Row header='Юридический'>{organization.legalAddress}</Row>
            <Row header='Фактический'>{organization.actualAddress}</Row>
          </Group>

          <Group header={<Header size='s'>Руководство</Header>}>
            <Row header='ФИО'>{organization.directorName}</Row>
            <Row header='Должность'>{organization.directorPosition}</Row>
          </Group>

          <Group header={<Header size='s'>Реквизиты</Header>}>
            <Row header='ИНН'>{organization.inn}</Row>
            <Row header='КПП'>{organization.kpp}</Row>
            <Row header='ОГРН'>{organization.ogrn}</Row>
            <Row header='Учредитель'>{organization.founders}</Row>
          </Group>
        </>
      )}
    </ModalPage>
  )
}

export default OrganizationModal
