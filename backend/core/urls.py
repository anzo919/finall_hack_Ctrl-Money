from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from common.views import NotificationsReadView, NotificationsView, health

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/health/', health),
    path('api/notifications/', NotificationsView.as_view()),
    path('api/notifications/read/', NotificationsReadView.as_view()),
    path('api/', include('accounts.urls')),
    path('api/', include('profiles.urls')),
    path('api/', include('documents.urls')),
    path('api/', include('scoring.urls')),
    path('api/', include('guarantees.urls')),
    path('api/', include('credit.urls')),
    path('api/', include('solidarity.urls')),
    path('api/', include('assistant.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
