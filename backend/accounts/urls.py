from django.urls import path

from . import views

urlpatterns = [
    path('auth/register/', views.RegisterView.as_view()),
    path('auth/token/', views.LoginView.as_view()),
    path('auth/token/refresh/', views.RefreshView.as_view()),
    path('me/', views.MeView.as_view()),
    path('users/lookup/', views.UserLookupView.as_view()),
]
