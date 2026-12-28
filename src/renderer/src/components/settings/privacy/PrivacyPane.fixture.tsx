import { defineFixture } from '../../../component-fixtures/component-fixture'
import { PrivacyPane } from './PrivacyPane'

export const thisComputer = defineFixture({
  width: 720,
  render: () => <PrivacyPane />
})
