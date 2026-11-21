package live.pinglet.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import live.pinglet.app.ui.PingletApp
import live.pinglet.app.ui.theme.PingletTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            PingletTheme {
                PingletApp()
            }
        }
    }
}
