import { createRequire } from 'node:module'
import path from 'node:path'
import { defineConfig, loadEnv } from '@rsbuild/core'
import { pluginBasicSsl } from '@rsbuild/plugin-basic-ssl'
import { pluginReact } from '@rsbuild/plugin-react'

const require = createRequire(import.meta.url)
const { version: packageVersion } = require('./package.json') as {
  version: string
}

const { publicVars } = loadEnv({ prefixes: ['VITE_'] })
const optionalPublicVars = {
  'import.meta.env.VITE_DIARY_SOURCE': JSON.stringify('server'),
  'import.meta.env.VITE_PRIVACY_POLICY_URL': JSON.stringify(''),
  'import.meta.env.VITE_USER_AGREEMENT_URL': JSON.stringify(''),
  'import.meta.env.VITE_PERSONAL_DATA_CONSENT_URL': JSON.stringify(''),
  // Без define rsbuild оставляет import.meta.env пустым объектом/undefined.
  'import.meta.env.VITE_APP_VERSION': JSON.stringify(
    process.env.VITE_APP_VERSION ?? packageVersion ?? '4.4.2'
  )
}

export default defineConfig({
  plugins: [pluginReact(), pluginBasicSsl()],
  output: {
    // polyfill: 'usage',
    minify: {
      jsOptions: {
        minimizerOptions: {
          compress: {
            drop_console: true,
            drop_debugger: true
          }
        }
      }
    },
    cleanDistPath: true
  },
  server: {
    port: 5173,
    base: import.meta.env.VITE_MODE === 'prod' ? './' : undefined
  },
  html: {
    template: './index.html'
  },
  source: {
    define: { ...optionalPublicVars, ...publicVars },
    alias: {
      '@runtime-api': path.resolve(
        __dirname,
        './src/shared/api/runtime/server.ts'
      ),
      '@vkontakte/vkui$': '@vkontakte/vkui/dist/cssm',
      '@utils': path.resolve(__dirname, './src/utils'),
      '@types': path.resolve(__dirname, './src/types'),
      '@config': path.resolve(__dirname, './src/config'),
      '@store': path.resolve(__dirname, './src/store'),
      '@hooks': path.resolve(__dirname, './src/hooks'),
      '@libs': path.resolve(__dirname, './src/libs'),
      '@api': path.resolve(__dirname, './src/api'),
      '@routes': path.resolve(__dirname, './src/routes'),
      '@views': path.resolve(__dirname, './src/views'),
      '@components': path.resolve(__dirname, './src/components')
    },
    entry: {
      index: './src/main.tsx'
    }
  },
  performance: {
    chunkSplit: {
      strategy: 'all-in-one'
    }
  }
})
