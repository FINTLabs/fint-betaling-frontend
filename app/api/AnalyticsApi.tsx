import { NovariApiManager } from 'novari-frontend-components';

const apiManager = new NovariApiManager({
    baseUrl: '',
});

const apiActionManager = new NovariApiManager({
    baseUrl: 'http://fint-analytics-frontend:3000',
});

const APP_NAME = 'fint-Elevfakturering';

type TrackEventType = 'page_view' | 'button_click' | 'search' | 'error' | 'action';

type TrackEventParams = {
    type: TrackEventType;
    path?: string;
    element?: string;
    tenant?: string;
    meta?: unknown;
};

class AnalyticsApi {
    private static createBody(params: TrackEventParams) {
        return {
            app: APP_NAME,
            type: params.type,
            path: params.path ?? null,
            element: params.element ?? null,
            tenant: params.tenant ?? null,
            meta: params.meta ?? null,
        };
    }

    private static async sendEvent(
        params: TrackEventParams,
        manager: NovariApiManager = apiManager,
        endpoint: string,
    ) {
        const functionName = `trackEvent:${params.type.replace('_', '-')}`;

        return manager.call({
            method: 'POST',
            endpoint: endpoint,
            functionName,
            body: this.createBody(params),
            additionalHeaders: {
                'x-analytics-token': 'change-me',
            },
        });
    }

    static async trackEvent(params: TrackEventParams) {
        return this.sendEvent(params, apiManager, `${import.meta.env.BASE_URL}_analytics/events`);
    }

    static async trackActionEvent(params: TrackEventParams) {
        return this.sendEvent(params, apiActionManager, '/api/events');
    }

    static async trackButtonClick(element: string, path: string, tenant?: string, meta?: unknown) {
        return this.trackEvent({
            type: 'button_click',
            path,
            element,
            tenant: tenant ?? '',
            meta: meta ?? null,
        });
    }

    static async trackSearch(path: string, meta: Record<string, unknown>, tenant?: string) {
        return this.trackEvent({
            type: 'search',
            path,
            tenant: tenant ?? '',
            meta,
        });
    }

    static async trackError(
        path: string,
        message: string,
        statusCode: number,
        tenant?: string,
        action?: string
    ) {
        return this.trackEvent({
            type: 'error',
            path,
            tenant,
            meta: {
                message,
                status: statusCode,
                action,
            },
        });
    }

    static async trackActionError(
        path: string,
        message: string,
        statusCode: number,
        tenant?: string,
        action?: string
    ) {
        return this.trackActionEvent({
            type: 'error',
            path,
            tenant,
            meta: {
                message,
                status: statusCode,
                action,
            },
        });
    }
}

export default AnalyticsApi;
