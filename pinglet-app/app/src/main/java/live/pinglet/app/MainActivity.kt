package live.pinglet.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import live.pinglet.app.ui.AuthNavigation
import live.pinglet.app.ui.SessionRuntime
import live.pinglet.app.ui.theme.PingletTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        SessionRuntime.ready = false
        val splashScreen = installSplashScreen()
        splashScreen.setKeepOnScreenCondition { !SessionRuntime.ready }
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            PingletTheme {
                AuthNavigation(launchUri = intent?.data)
            }
        }
    }
}
