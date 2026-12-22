import React from 'react'

import useMediaQuery from '@mui/material/useMediaQuery'
import { createTheme, ThemeProvider } from '@mui/material/styles'
import CssBaseline from '@mui/material/CssBaseline'

import {
  HashRouter,
  Route,
  Routes,
  useNavigate,
  useSearchParams,
} from 'react-router'
import { enqueueSnackbar, SnackbarProvider } from 'notistack'
import Snowfall from 'react-snowfall'

import { ComponentPage } from './component/common'
import NotFoundPage from './notFound'
import {
  COMPONENT_PATH,
  LOGIN_PATH,
  MONITORING_PATH,
  OAUTH_STATE_KEY,
  PKCE_VERIFIER_KEY,
  SERVICES_PATH,
  errorSnackbarProps,
  tabConfig,
  TOKEN_KEY,
  SHOW_SNOWFLAKES,
} from './consts'
import { LoginPage } from './login'
import { LandingPage } from './landing'
import { MonitoringPage } from './extensions/monitoring'
import { ServicesPage } from './extensions/service'
import { FeatureProvider } from './feature'
import { auth } from './api'
import { isWinterComing } from './util'
import SnackbarWithDetails from './util/snackbarWithDetails'


export let originalGetContrastText

export const ConfigContext = React.createContext()
export const FeatureContext = React.createContext()
export const FeatureRegistrationContext = React.createContext()
export const SearchParamContext = React.createContext()


const App = () => {
  const prefersDarkMode = useMediaQuery('(prefers-color-scheme: dark)')
  const [themeMode, setThemeMode] = React.useState(prefersDarkMode)
  const [showSnowflakes, setShowSnowflakes] = React.useState(() => {
    // default to false if user did not explicitly enable snowflakes
    const storedValue = JSON.parse(localStorage.getItem(SHOW_SNOWFLAKES))
    return storedValue === null ? false : storedValue
  })

  const url = new URL(document.location)
  // client_id indicates we are coming back from auth-server
  const [pendingLogin, setPendingLogin] = React.useState(Boolean(url.searchParams.get('client_id')))

  React.useEffect(() => {
    localStorage.setItem(SHOW_SNOWFLAKES, showSnowflakes)
  }, [showSnowflakes])

  React.useEffect(() => {
    setThemeMode(prefersDarkMode)
    document.title = import.meta.env.VITE_DASHBOARD_TITLE
  }, [prefersDarkMode])

  const switchThemeMode = () => {
    setThemeMode(!themeMode)
  }

  const OdgLogoColors = {
    light: '#019aff',
    middle: '#0c61f1',
    dark: '#0e35c6',
  }
  Object.freeze(OdgLogoColors)

  const { palette } = createTheme()
  const theme = createTheme({
    palette: {
      primary: {
        main: '#424242',
      },
      secondary: {
        main: themeMode ? OdgLogoColors.light : OdgLogoColors.dark,
      },
      background: {
        main: themeMode ? '#20000000' : '#ffffff',
        white: '#ffffff',
        lightgrey: '#424242',
        grey: '#2b2b2b',
        darkgrey: '#212121',
      },
      text: {
        main: themeMode ? '#ffffff' : '#000000',
        white: '#ffffff',
        grey: '#808080',
      },
      levelDebug: palette.augmentColor({
        color: {
          main: themeMode ? '#ffffff' : '#000000',
        }
      }),
      levelInfo: palette.augmentColor({
        color: {
          main: themeMode ? '#66bb6a' : '#44c643', // green
        }
      }),
      levelWarning: palette.augmentColor({
        color: {
          main: themeMode ? '#ffa726' : '#ff914b', // orange
        }
      }),
      levelError: palette.augmentColor({
        color: {
          main: '#f44336', // red
        }
      }),
      high: palette.augmentColor({
        color: {
          main: '#ff5722', // deepOrange[500]
        }
      }),
      critical: palette.augmentColor({
        color: {
          main: '#f44336', // red[500]
        }
      }),
      blocker: palette.augmentColor({
        color: {
          main: '#d50000', // red[A700]
        }
      }),
      snackbarWhite: {
        main: '#F2F3F4',
      },
      lightRed: {
        main: '#d32f2f',
      },
      snowflake: {
        main: themeMode ? '#ffffff' : '#6994b7',
      },
      snowflakeIcon: palette.augmentColor({
        color: {
          main: themeMode ? '#65adff' : '#19518d',
        }
      }),
      mode: themeMode ? 'dark' : 'light',
    },
    bomButton: {
      color: themeMode ? 'white' : 'black'
    },
    dependentComponentOverview: {
      color: themeMode ? '#99ff9980' : '#99ff9980'
    },
    odg: {
      light: OdgLogoColors.light,
      middle: OdgLogoColors.middle,
      dark: OdgLogoColors.dark,
    }
  })

  const configValue = {
    prefersDarkMode: themeMode,
    switchThemeMode: switchThemeMode,
    getContrastText: theme.palette.getContrastText,
    toggleSnowflakes: () => setShowSnowflakes(prev => !prev),
    showSnowflakes: showSnowflakes,
    isLoginPending: pendingLogin,
    setIsLoginPending: setPendingLogin,
  }

  const featureListenerRegistrationHandler = (state, action) => {
    const registerOnFeatureChangedListener = ({
      name,
      callback,
    }) => {
      return {
        ...state,
        [name]: [...(state[name] || []), callback],
      }
    }

    const unregisterOnFeatureChangedListener = ({
      name,
      callback,
    }) => {
      return {
        ...state,
        [name]: state[name].filter(c => c !== callback)
      }
    }

    const {instruction, featureName, callback} = action

    if (instruction == 'register') {
      return registerOnFeatureChangedListener({
        name: featureName,
        callback: callback,
      })
    } else if (instruction == 'unregister') {
      return unregisterOnFeatureChangedListener({
        name: featureName,
        callback: callback,
      })
    }
  }

  /**
   * `featureListenerRegistration` contains a list of callbacks for feature names, which will be invoked upon successful feature fetching.
   *
   * `dispatchFeatureListenerRegistration` accepts an (registration)instruction ([un]register), a feature name, and a callback.
   * Based on instruction, the callback for a feature name is either registered or unregistered.
   * Components should register on mount and unregister on unmount.
   *
   * Both are globally exposed via context:
   *   `FeatureContext` to access `featureListenerRegistration`
   *   `FeatureRegistrationContext` to access `dispatchFeatureListenerRegistration`
   *
   * The `FeatureContext` is not meant to be used by any other component than `FeatureProvider`, as this component fetches features and invokes registered callbacks.
   * Components should only handle their feature callback registration via `FeatureRegistrationContext`.
   * This process is only the way components should access feature data on their own, getting feature data passed down from parent is acceptable.
   *
   * Ultimately, components must consider three cases w.r.t. features:
   * - features not available (still fetching)
   * - feature not available (isAvailable === false, convenience attribute is added to feature and based on feature state)
   * - feature available
   *
   * Examples:
   * To register on mount and unregister on unmount the "useEffect" hook can be used with an empty dependencies array.
   * Therefore, the registration instruction is executed and unregistration instruction returned as function.
   * `registerCallbackHandler` deduplicates this for an easy re-use.

     const [feature, setFeature] = React.useState()
     const featureRegistrationContext = React.useContext(FeatureRegistrationContext)

     React.useEffect(() => {
       return registerCallbackHandler({
         featureRegistrationContext: featureRegistrationContext,
         featureName: <my-feature>,
         callback: ({feature}) => setFeature(feature),
       })
     }, [])
   */
  const [featureListenerRegistration, dispatchFeatureListenerRegistration] = React.useReducer(featureListenerRegistrationHandler, {})

  return (
    <ThemeProvider theme={theme}>
      <SnackbarProvider
        maxSnack={4}
        Components={{
          snackbarWithDetails: SnackbarWithDetails,
        }}
      >
        <ConfigContext.Provider value={configValue}>
          <FeatureContext.Provider value={featureListenerRegistration}>
            <FeatureRegistrationContext.Provider value={dispatchFeatureListenerRegistration}>
              <AuthProvider/>
              <FeatureProvider/>
              <CssBaseline/>
              <Router/>
              {(showSnowflakes && isWinterComing()) && <Snowfall
                color={theme.palette.snowflake.main}
                snowflakeCount={80}
                speed={[2.0, 4.0]}
                radius={[1.0, 4.0]}
              />}
            </FeatureRegistrationContext.Provider>
          </FeatureContext.Provider>
        </ConfigContext.Provider>
      </SnackbarProvider>
    </ThemeProvider>
  )
}


const InnerRouter = () => {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [token, setToken] = React.useState(JSON.parse(localStorage.getItem(TOKEN_KEY)))
  const configContext = React.useContext(ConfigContext)

  addEventListener('token', () => setToken(JSON.parse(localStorage.getItem(TOKEN_KEY))))

  React.useEffect(() => {
    const url = new URL(document.location)
    if (!token) {
      navigate(LOGIN_PATH)
    } else if (url.hash.startsWith(`#${LOGIN_PATH}`)) {
      // navigate to landing page if login page is open but user is logged in
      navigate('/')
      configContext.setIsLoginPending(false)
    }
  }, [token, navigate])

  const searchParamConfig = {
    update: (obj) => {
      setSearchParams(prev => {
        return {
          ...Object.fromEntries(prev.entries()),
          ...obj,
        }
      })
    },
    get: (param) => {
      return searchParams.get(param)
    },
    getAll: (param) => {
      return searchParams.getAll(param)
    },
    getDefault: (param) => {
      const defaultValues = {
        'view': tabConfig.BOM.id,
        'version': 'greatest',
      }
      return defaultValues[param]
    },
    set: (params) => {
      setSearchParams(params)
    },
    delete: (key) => {
      setSearchParams(prev => {
        prev.delete(key)
        return prev
      })
    }
  }

  return <SearchParamContext.Provider value={searchParamConfig}>
    <Routes>
      <Route
        path={`${LOGIN_PATH}/*`}
        element={<LoginPage/>}
      />
      <Route
        path={`${COMPONENT_PATH}/*`}
        element={<ComponentPage/>}
      />
      <Route
        path={`${SERVICES_PATH}/*`}
        element={<ServicesPage/>}
      />
      <Route
        path={`${MONITORING_PATH}/*`}
        element={<MonitoringPage/>}
      />
      <Route
        path='/'
        element={<LandingPage/>}
      />
      <Route
        path='*'
        element={<NotFoundPage/>}
      />
    </Routes>
  </SearchParamContext.Provider>
}


const Router = () => {
  return <HashRouter>
    <InnerRouter/>
  </HashRouter>
}

const AuthProvider = () => {
  const searchParams = new URLSearchParams(window.location.search)
  const configContext = React.useContext(ConfigContext)
  const code = searchParams.get('code')
  const clientId = searchParams.get('client_id')
  const state = searchParams.get('state')

  React.useEffect(() => {
    if (!code || !clientId) return

    const oAuthLogin = async () => {
      const url = new URL(document.location)
      // clear code from URL (replaceState, so the code-bearing URL does not stay in the
      // browser history)
      url.searchParams.delete('code')
      url.searchParams.delete('client_id')
      url.searchParams.delete('state')

      window.history.replaceState('', '', url)

      // verify the `state` echoed by the OAuth provider against the one stored when the
      // login was initiated -> protects against login CSRF
      const expectedState = sessionStorage.getItem(OAUTH_STATE_KEY)
      sessionStorage.removeItem(OAUTH_STATE_KEY)

      const codeVerifier = sessionStorage.getItem(PKCE_VERIFIER_KEY)
      sessionStorage.removeItem(PKCE_VERIFIER_KEY)

      if (!expectedState || state !== expectedState) {
        configContext.setIsLoginPending(false)
        enqueueSnackbar(
          'OAuth login aborted: the state returned by the OAuth provider did not match, please try to login again',
          {
            ...errorSnackbarProps,
          }
        )
        return
      }

      const redirectUri = new URL(document.location.origin)
      redirectUri.searchParams.set('client_id', clientId)

      try {
        // the delivery-service returns only non-sensitive session metadata (version + exp) in
        // the body; the signed session JWT is kept in an httponly cookie we cannot read here
        const sessionMeta = await auth.auth({code, clientId, redirectUri, codeVerifier})
        localStorage.setItem(TOKEN_KEY, JSON.stringify(sessionMeta))
        dispatchEvent(new Event('token'))
      } catch (e) {
        configContext.setIsLoginPending(false)
        enqueueSnackbar(
          e.toString(),
          {
            ...errorSnackbarProps,
          }
        )
      }
    }
    oAuthLogin()
  }, [code, clientId])
}

export default App
