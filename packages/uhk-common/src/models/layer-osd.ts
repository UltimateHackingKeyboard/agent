export interface LayerOsdKeyNote {
    index: number;
    note: string;
}

export interface LayerOsdAppearance {
    backgroundOpacity: number;
    contentOpacity: number;
    width: number;
    height: number;
    positionX: number;
    positionY: number;
}

export interface LayerOsdSvgRequest {
    requestId: number;
    layerNumber: number;
}

export interface LayerOsdSvgReply {
    requestId: number;
    layerNumber: number;
    layerName: string;
    keymapName: string;
    svg?: string;
    keyNotes: LayerOsdKeyNote[];
}

export interface LayerOsdShowPayload {
    layerNumber: number;
    layerName: string;
    keymapName: string;
    svg?: string;
    keyNotes: LayerOsdKeyNote[];
    appearance?: LayerOsdAppearance;
    animationsEnabled?: boolean;
}

export interface LayerOsdEditorInitPayload {
    appearance: LayerOsdAppearance;
    preview?: LayerOsdShowPayload;
}
