from django.urls import path

from . import views

urlpatterns = [
    path('profile/', views.ProfileView.as_view()),
    path('profile/identity/', views.IdentityView.as_view()),
    path('profile/kashy/connect/', views.KashyConnectView.as_view()),
    path('wallet/', views.WalletView.as_view()),
    path('profile/bank/verify/', views.BankVerifyView.as_view()),
    path('profile/facts/', views.FactListView.as_view()),
    path('profile/facts/<int:pk>/<str:decision>/', views.FactDecisionView.as_view()),
    path('profile/facts/all/<str:decision>/', views.FactDecisionView.as_view()),
]
