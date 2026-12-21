package app.plna.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews

/**
 * "기록" 버튼 위젯. 누르면 PLNA 홈의 "오늘의 기록" 카드(잘한 일·보완할 것·오늘 한 일·일기)를
 * 펼친 채로 연다. 주소 끝의 `?record=1` 을 보고 웹 앱이 카드를 펼치고 그 위치로 내려간다.
 *
 * 서버 데이터를 읽지 않으므로 토큰이 필요 없고, 설정 화면도 없다. 주소만 설정값(기본 plna.vercel.app)을 따른다.
 */
class RecordWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, manager: AppWidgetManager, widgetIds: IntArray) {
        widgetIds.forEach { render(context, manager, it) }
    }

    companion object {
        fun render(context: Context, manager: AppWidgetManager, widgetId: Int) {
            val views = RemoteViews(context.packageName, R.layout.widget_record)
            val url = ConfigStore.load(context).endpoint("/?record=1")
            views.setOnClickPendingIntent(
                R.id.record_root,
                PendingIntent.getActivity(
                    context,
                    widgetId,
                    Intent(Intent.ACTION_VIEW, Uri.parse(url)),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                ),
            )
            manager.updateAppWidget(widgetId, views)
        }
    }
}
