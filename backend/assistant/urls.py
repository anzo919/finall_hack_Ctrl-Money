from django.urls import path

from . import views

urlpatterns = [
    path('assistant/thread/', views.ThreadView.as_view()),
    path('assistant/messages/', views.MessagesView.as_view()),
    path('assistant/messages/<uuid:message_id>/status/', views.MessageStatusView.as_view()),
    path('assistant/actions/<int:action_id>/answer/', views.ActionAnswerView.as_view()),
    path('assistant/actions/<int:action_id>/confirm/', views.ActionConfirmView.as_view()),
    path('assistant/actions/<int:action_id>/cancel/', views.ActionCancelView.as_view()),
    path('assistant/reset/', views.ResetView.as_view()),
]
