from django.urls import path

from . import views

urlpatterns = [
    path('garant/profile/', views.GarantProfileView.as_view()),
    path('garant/documents/', views.GarantDocumentView.as_view()),
    path('garant/submit/', views.GarantSubmitView.as_view()),
    path('garant/requests/', views.IncomingRequestsView.as_view()),
    path('garant/requests/<int:pk>/<str:decision>/', views.DecideRequestView.as_view()),
    path('guarantees/requests/', views.OutgoingRequestsView.as_view()),
    path('guarantees/requests/<int:pk>/cancel/', views.CancelRequestView.as_view()),
    path('groups/mine/', views.MyGroupView.as_view()),
    path('groups/<int:pk>/invite/', views.GroupInviteView.as_view()),
    path('groups/<int:pk>/join/', views.GroupJoinView.as_view()),
]
