from django.urls import path

from . import views

urlpatterns = [
    path('documents/', views.DocumentListView.as_view()),
    path('documents/batches/', views.BatchCreateView.as_view()),
    path('documents/batches/<uuid:pk>/', views.BatchDetailView.as_view()),
    path('documents/batches/<uuid:pk>/status/', views.BatchStatusView.as_view()),
    path('documents/batches/<uuid:pk>/retry/', views.BatchRetryView.as_view()),
]
