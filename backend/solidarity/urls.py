from django.urls import path

from . import views

urlpatterns = [
    path('solidarity/pools/current/', views.CurrentPoolView.as_view()),
    path('solidarity/pools/<int:pk>/donate/', views.DonateView.as_view()),
    path('solidarity/pools/<int:pk>/allocate/', views.AllocateView.as_view()),
]
