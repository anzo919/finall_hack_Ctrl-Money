from django.urls import path

from . import views

urlpatterns = [
    path('offers/recommended/', views.RecommendedOffersView.as_view()),
    path('credit/requests/', views.BorrowerRequestsView.as_view()),
    path('credit/requests/<uuid:pk>/', views.BorrowerRequestDetailView.as_view()),
    path('credit/requests/<uuid:pk>/repay/', views.RepayView.as_view()),
    path('lender/requests/', views.LenderQueueView.as_view()),
    path('lender/requests/<uuid:pk>/', views.LenderRequestDetailView.as_view()),
    path('lender/requests/<uuid:pk>/<str:action>/', views.LenderDecisionView.as_view()),
]
