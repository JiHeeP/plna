package app.plna.widget

import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import android.widget.RemoteViewsService

/** "오늘의 할 일" 위젯 목록의 각 줄을 만든다. */
class TodoRemoteViewsService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory =
        TodoViewsFactory(applicationContext)
}

private class TodoViewsFactory(private val context: Context) : RemoteViewsService.RemoteViewsFactory {

    private var snapshot: PlnaApi.TodoSnapshot? = null

    override fun onCreate() = Unit

    override fun onDataSetChanged() {
        val config = ConfigStore.load(context)
        val fresh = PlnaApi.fetchTodos(config)
        if (fresh != null) {
            snapshot = fresh
            val summary = if (fresh.todos.isEmpty()) {
                fresh.date
            } else {
                context.getString(R.string.todo_status, fresh.open, fresh.todos.size)
            }
            WidgetStatus.write(context, WidgetStatus.TODOS, summary)
        } else if (!config.isComplete) {
            snapshot = null
            WidgetStatus.write(context, WidgetStatus.TODOS, "")
        }
    }

    override fun onDestroy() {
        snapshot = null
    }

    override fun getCount(): Int = snapshot?.todos?.size ?: 0

    override fun getViewAt(position: Int): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_habit_row)
        val todo = snapshot?.todos?.getOrNull(position) ?: return views

        views.setTextViewText(R.id.row_check, context.getString(
            if (todo.completed) R.string.glyph_checked else R.string.glyph_unchecked,
        ))
        val label = if (todo.categoryIcon.isBlank()) todo.text else "${todo.categoryIcon} ${todo.text}"
        views.setTextViewText(R.id.row_name, label)
        views.setTextColor(
            R.id.row_name,
            context.getColor(if (todo.completed) R.color.widget_muted else R.color.widget_text),
        )

        views.setOnClickFillInIntent(
            R.id.row_root,
            Intent().apply {
                putExtra(TodoWidgetProvider.EXTRA_TODO_ID, todo.id)
                putExtra(TodoWidgetProvider.EXTRA_COMPLETED, todo.completed)
                putExtra(TodoWidgetProvider.EXTRA_DATE, snapshot?.date.orEmpty())
            },
        )
        return views
    }

    override fun getLoadingView(): RemoteViews? = null

    override fun getViewTypeCount(): Int = 1

    override fun getItemId(position: Int): Long =
        snapshot?.todos?.getOrNull(position)?.id?.hashCode()?.toLong() ?: position.toLong()

    override fun hasStableIds(): Boolean = true
}
