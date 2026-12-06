from django.urls import path

from . import views

urlpatterns = [
    path('offers/recommended/', views.RecommendedOffersView.as_view()),
    # Client
    path('credit/requests/', views.BorrowerRequestsView.as_view()),
    path('credit/requests/<uuid:pk>/', views.BorrowerRequestDetailView.as_view()),
    path('credit/requests/<uuid:pk>/repay/', views.RepayView.as_view()),
    path('credit/requests/<uuid:pk>/<str:action>/', views.BorrowerActionView.as_view()),  # reply | accept-offer | decline-offer | sign | withdraw
    # Garants co-sign the contract
    path('credit/contracts/', views.GarantContractsView.as_view()),
    path('credit/contracts/<uuid:pk>/sign/', views.GarantSignView.as_view()),
    # Institution
    path('lender/requests/', views.LenderQueueView.as_view()),
    path('lender/requests/<uuid:pk>/', views.LenderRequestDetailView.as_view()),
    path('lender/requests/<uuid:pk>/<str:action>/', views.LenderActionView.as_view()),  # instruction | opinion | committee | validate-payment
]
