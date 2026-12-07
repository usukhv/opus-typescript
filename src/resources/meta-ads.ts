// Meta ads of a connected ad account: campaigns, ad sets, ads and their insights.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions, Transport } from "../core/transport.js";
import type {
  AdCampaignCreateParams,
  AdCreateParams,
  AdInsightList,
  AdInsightParams,
  AdObject,
  AdObjectListParams,
  AdObjectUpdateParams,
  AdSetCreateParams,
  WelcomeMessageFlow,
  WelcomeMessageFlowCreateParams,
  WelcomeMessageFlowDeleted,
  WelcomeMessageFlowList,
} from "../types.js";
import { APIResource } from "./resource.js";

export class MetaAdCampaigns extends APIResource {
  list(accountId: string, params?: AdObjectListParams, options?: RequestOptions): PagePromise<AdObject> {
    return this.page("listAdCampaigns", { path: { id: accountId }, query: params, options });
  }

  create(accountId: string, params: AdCampaignCreateParams, options?: RequestOptions): APIPromise<AdObject> {
    return this.call("createAdCampaign", { path: { id: accountId }, body: params, options });
  }
}

export class MetaAdSets extends APIResource {
  list(accountId: string, params?: AdObjectListParams, options?: RequestOptions): PagePromise<AdObject> {
    return this.page("listAdSets", { path: { id: accountId }, query: params, options });
  }

  create(accountId: string, params: AdSetCreateParams, options?: RequestOptions): APIPromise<AdObject> {
    return this.call("createAdSet", { path: { id: accountId }, body: params, options });
  }
}

export class MetaAdsAds extends APIResource {
  list(accountId: string, params?: AdObjectListParams, options?: RequestOptions): PagePromise<AdObject> {
    return this.page("listAds", { path: { id: accountId }, query: params, options });
  }

  create(accountId: string, params: AdCreateParams, options?: RequestOptions): APIPromise<AdObject> {
    return this.call("createAd", { path: { id: accountId }, body: params, options });
  }
}

/** The welcome messages of click-to-message ads: a Page's flows or a WhatsApp account's sequences. */
export class MetaWelcomeMessageFlows extends APIResource {
  /** The account's flows or sequences, read from the platform. Always one page. */
  list(accountId: string, options?: RequestOptions): APIPromise<WelcomeMessageFlowList> {
    return this.call("listWelcomeMessageFlows", { path: { id: accountId }, options });
  }

  create(
    accountId: string,
    params: WelcomeMessageFlowCreateParams,
    options?: RequestOptions,
  ): APIPromise<WelcomeMessageFlow> {
    return this.call("createWelcomeMessageFlow", { path: { id: accountId }, body: params, options });
  }

  /** Deletes a flow or sequence no ad uses. */
  delete(accountId: string, flowId: string, options?: RequestOptions): APIPromise<WelcomeMessageFlowDeleted> {
    return this.call("deleteWelcomeMessageFlow", { path: { id: accountId, flow_id: flowId }, options });
  }
}

export class MetaAds extends APIResource {
  readonly campaigns: MetaAdCampaigns;
  readonly adSets: MetaAdSets;
  /** The ads themselves (`/ads/ads`). */
  readonly ads: MetaAdsAds;
  /** The welcome messages a click-to-message ad's chat starts with (`/welcome-message-flows`). */
  readonly welcomeMessageFlows: MetaWelcomeMessageFlows;

  constructor(transport: Transport) {
    super(transport);
    this.campaigns = new MetaAdCampaigns(transport);
    this.adSets = new MetaAdSets(transport);
    this.ads = new MetaAdsAds(transport);
    this.welcomeMessageFlows = new MetaWelcomeMessageFlows(transport);
  }

  /** Updates a campaign, ad set or ad by the platform's id of the object (for example pause or rename it). */
  updateObject(
    accountId: string,
    objectId: string,
    params: AdObjectUpdateParams,
    options?: RequestOptions,
  ): APIPromise<AdObject> {
    return this.call("updateAdObject", { path: { id: accountId, object_id: objectId }, body: params, options });
  }

  /** Insights of the ad account at a `level`, over a `date_preset`. Always one page. */
  insights(accountId: string, params?: AdInsightParams, options?: RequestOptions): APIPromise<AdInsightList> {
    return this.call("getAdInsights", { path: { id: accountId }, query: params, options });
  }
}
