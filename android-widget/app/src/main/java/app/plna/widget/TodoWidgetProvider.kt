package app.plna.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import java.util.concurrent.Executors

/**
 * "오늘의 할 일" 홈 화면 위젯.
 *
 * 습관 위젯([HabitWidgetProvider])과 같은 틀이다. 목록은 [TodoRemoteViewsService] 가 채우고,
 * 줄을 누르면 완료 체크를 서버에 저장한 뒤 목록을 다시 읽는다. 주소·토큰 설정도 습관 위젯과 같이 쓴다.
 */
class TodoWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, manager: AppWidgetManager, widgetIds: IntArray) {
        widgetIds.forEach { render(context, manager, it) }
        // 30분 주기 갱신 때 목록도 새로 읽는다.
        manager.notifyAppWidgetViewDataChanged(widgetIds, R.id.habit_list)
    }

    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            ACTION_TOGGLE -> {
                val todoId = intent.getStringExtra(EXTRA_TODO_ID).orEmpty()
                val date = intent.getStringExtra(EXTRA_DATE).orEmpty()
                val next = !intent.getBooleanExtra(EXTRA_COMPLETED, false)
                if (todoId.isNotBlank()) toggle(context, todoId, date, next)
            }
            ACTION_REFRESH -> refresh(context)
            else -> Unit
        }
        super.onReceive(context, intent)
    }

    private fun toggle(context: Context, todoId: String, date: String, completed: Boolean) {
        val appContext = context.applicationContext
        val pending = goAsync()
        worker.execute {
            try {
                PlnaApi.toggleTodo(ConfigStore.load(appContext), todoId, date, completed)
            } finally {
                refresh(appContext)
                pending.finish()
            }
        }
    }

    companion object {
        const val ACTION_TOGGLE = "app.plna.widget.action.TODO_TOGGLE"
        const val ACTION_REFRESH = "app.plna.widget.action.TODO_REFRESH"
        const val EXTRA_TODO_ID = "todo_id"
        const val EXTRA_DATE = "date"
        const val EXTRA_COMPLETED = "completed"

        private val worker = Executors.newSingleThreadExecutor()

        fun widgetIds(context: Context): IntArray =
            AppWidgetManager.getInstance(context)
                .getAppWidgetIds(ComponentName(context, TodoWidgetProvider::class.java))

        fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = widgetIds(context)
            if (ids.isEmpty()) return
            manager.notifyAppWidgetViewDataChanged(ids, R.id.habit_list)
            ids.forEach { render(context, manager, it) }
        }

        fun render(context: Context, manager: AppWidgetManager, widgetId: Int) {
            // 습관 위젯과 같은 레이아웃을 쓴다. 목록 id 이름만 habit_list 로 남아 있다.
            val views = RemoteViews(context.packageName, R.layout.widget_habits)
            val config = ConfigStore.load(context)

            views.setTextViewText(R.id.widget_title, context.getString(R.string.todo_widget_label))
            views.setTextViewText(R.id.widget_status, WidgetStatus.read(context, WidgetStatus.TODOS))
            views.setEmptyView(R.id.habit_list, R.id.widget_empty)
            views.setTextViewText(
                R.id.widget_empty,
                context.getString(
                    if (config.isComplete) R.string.empty_todos else R.string.empty_not_configured,
                ),
            )

            val listIntent = Intent(context, TodoRemoteViewsService::class.java).apply {
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                data = Uri.parse(toUri(Intent.URI_INTENT_SCHEME))
            }
            views.setRemoteAdapter(R.id.habit_list, listIntent)

            val template = Intent(context, TodoWidgetProvider::class.java).apply {
                action = ACTION_TOGGLE
            }
            views.setPendingIntentTemplate(
                R.id.habit_list,
                PendingIntent.getBroadcast(
                    context,
                    widgetId,
                    template,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE,
                ),
            )

            val refreshIntent = Intent(context, TodoWidgetProvider::class.java).apply {
                action = ACTION_REFRESH
            }
            views.setOnClickPendingIntent(
                R.id.widget_refresh,
                PendingIntent.getBroadcast(
                    context,
                    widgetId,
                    refreshIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                ),
            )

            // 제목을 누르면 PLNA 홈(할 일 목록이 있는 화면)을 브라우저로 연다.
            views.setOnClickPendingIntent(
                R.id.widget_title,
                PendingIntent.getActivity(
                    context,
                    widgetId,
                    Intent(Intent.ACTION_VIEW, Uri.parse(config.endpoint("/"))),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                ),
            )

            manager.updateAppWidget(widgetId, views)
        }
    }
}
