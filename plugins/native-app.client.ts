import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'

// Comportement natif de base : bouton retour Android.
export default defineNuxtPlugin(() => {
  if (!Capacitor.isNativePlatform()) {
    return
  }

  const router = useRouter()
  const { processQueue } = useOfflineSync()

  void App.addListener('backButton', ({ canGoBack }) => {
    const path = router.currentRoute.value.path

    if (path === '/mobile' || path === '/login' || !canGoBack) {
      void App.minimizeApp()
    }
    else {
      router.back()
    }
  })

  // Reprendre automatiquement les envois suspendus quand l’application revient au premier plan.
  // On en profite pour rafraîchir le compteur d'actions assignées : le
  // WebSocket Realtime est coupé pendant la mise en veille, le badge resterait
  // sinon figé sur la valeur d'avant la pause.
  const { compterActionsOuvertes } = useActionsCommerciales()
  void App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) {
      void processQueue()
      void compterActionsOuvertes()
    }
  })

  // Notifications push : l'app fermée, le Realtime ne tourne plus. FCM prend le
  // relais pour les actions assignées. L'enregistrement demande une session :
  // au premier lancement l'utilisateur n'est pas encore connecté, d'où le watch.
  const { initialiser } = usePushNotifications()
  const utilisateur = useSupabaseUser()
  if (utilisateur.value?.id) void initialiser()
  watch(utilisateur, (u) => { if (u?.id) void initialiser() })

  // Barre de statut : icônes claires sur l'en-tête rouge, réglées par le thème
  // Android (android:windowLightStatusBar, styles.xml). Le plugin
  // @capacitor/status-bar est retiré en 1.0.24 : il appelait à chaque démarrage
  // getStatusBarColor / setStatusBarColor, obsolètes depuis Android 15 et
  // signalés par la Play Console.
})
