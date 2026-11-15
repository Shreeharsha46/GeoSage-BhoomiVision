import { useState, useEffect, useRef, useMemo } from 'react';
import { MapContainer, TileLayer, GeoJSON, LayersControl, ZoomControl } from 'react-leaflet';
import L from 'leaflet';
import { difference, union, intersect } from '@turf/turf';
import { Search, Upload, RefreshCw, MapPin, Info, X, Filter } from 'lucide-react';
import { getParcels } from '../utils/storage';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';

// Fix default marker icons
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Base layer configurations - return props for React Leaflet TileLayer
const getBaseLayerConfig = (defaultLayer) => {
  const layers = {
    'OpenStreetMap': {
      url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    },
    'Satellite (Esri)': {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community',
      maxZoom: 19,
    },
  };
  return layers;
};

const styleOfficial = (feature) => ({
  weight: 2,
  color: '#22c55e',
  fillColor: '#22c55e',
  fillOpacity: 0.2,
  dashArray: '5, 5',
});

const styleUser = (feature) => ({
  weight: 2,
  color: '#06b6d4',
  fillColor: '#06b6d4',
  fillOpacity: 0.2,
  dashArray: '5, 5',
});

const styleHighlight = (feature) => ({
  weight: 3,
  color: '#fbbf24',
  fillColor: '#fbbf24',
  fillOpacity: 0.3,
});

const styleOverlap = (feature) => ({
  weight: 2,
  color: '#fbbf24',
  fillColor: '#fbbf24',
  fillOpacity: 0.4,
});

const styleOnlyOfficial = (feature) => ({
  weight: 2,
  color: '#ef4444',
  fillColor: '#ef4444',
  fillOpacity: 0.3,
  dashArray: '5, 5',
});

const styleOnlyUser = (feature) => ({
  weight: 2,
  color: '#3b82f6',
  fillColor: '#3b82f6',
  fillOpacity: 0.3,
  dashArray: '5, 5',
});

export default function MapView() {
  const [officialGeoJSON, setOfficialGeoJSON] = useState(null);
  const [userGeoJSON, setUserGeoJSON] = useState(null);
  const [comparisonResult, setComparisonResult] = useState(null);
  const [selectedParcel, setSelectedParcel] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const { success, error, info } = useToast();
  const { settings } = useSettings();
  const mapRef = useRef(null);

  // Load official sample parcels on mount
  useEffect(() => {
    fetch('/sample-parcels.geojson')
      .then(r => r.json())
      .then(data => setOfficialGeoJSON(data))
      .catch(() => error('Failed to load sample parcels.'));
  }, []);

  const parcelList = useMemo(() => officialGeoJSON?.features || [], [officialGeoJSON]);


  const handleOfficialUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try { setOfficialGeoJSON(JSON.parse(reader.result)); success('Official boundaries loaded.'); }
      catch { error('Invalid GeoJSON.'); }
    };
    reader.readAsText(file);
  };

  const handleUserUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try { setUserGeoJSON(JSON.parse(reader.result)); success('User boundaries loaded.'); }
      catch { error('Invalid GeoJSON.'); }
    };
    reader.readAsText(file);
  };

  const runComparison = () => {
    if (!officialGeoJSON || !userGeoJSON) { error('Load both datasets first.'); return; }
    setLoading(true);
    setErrorMessage('');
    try {
      const off = officialGeoJSON;
      const usr = userGeoJSON;
      // Convert geometries to proper Features for Turf.js operations
      const toFeatures = (geojson) => geojson.features.map(f => ({
        type: 'Feature',
        geometry: f.geometry,
        properties: f.properties || {}
      }));
      const offUnion = union({ type: 'FeatureCollection', features: toFeatures(off) });
      const usrUnion = union({ type: 'FeatureCollection', features: toFeatures(usr) });
      if (!offUnion || !usrUnion) throw new Error('Union failed');
      const overlap = intersect(offUnion, usrUnion);
      const onlyOfficial = difference(offUnion, usrUnion);
      const onlyUser = difference(usrUnion, offUnion);
      setComparisonResult({ overlap, onlyOfficial, onlyUser });
      success('Comparison complete.');
    } catch (e) { error('Comparison error: ' + e.message); setErrorMessage(e.message); }
    finally { setLoading(false); }
  };

  const flyToParcel = (feat) => {
    if (!mapRef.current) return;
    const bounds = L.geoJSON(feat.geometry).getBounds();
    mapRef.current.leafletElement.flyToBounds(bounds, { maxZoom: 18 });
    setSelectedParcel(feat.properties);
  };

  const handleSearch = () => {
    if (!searchTerm.trim()) return;
    const found = parcelList.find(f => 
      f.properties.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      f.properties.location.toLowerCase().includes(searchTerm.toLowerCase())
    );
    if (found) flyToParcel(found);
    else info('No parcel found matching: ' + searchTerm);
  };

  const clearSearch = () => {
    setSearchTerm('');
    setSelectedParcel(null);
  };

  const handleClearOfficial = () => { setOfficialGeoJSON(null); setComparisonResult(null); };
  const handleClearUser = () => { setUserGeoJSON(null); setComparisonResult(null); };
  const handleClearAll = () => { 
    setOfficialGeoJSON(null); 
    setUserGeoJSON(null); 
    setComparisonResult(null); 
    setSelectedParcel(null);
  };

  const filteredParcels = parcelList.filter(f => 
    f.properties.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
    f.properties.location.toLowerCase().includes(searchTerm.toLowerCase())
  );


  return (
    <div className="map-view" style={{ display: 'flex', flexDirection: 'column', height: '100vh', minHeight: '600px' }}>
      {/* Toolbar */}
      <div className="map-toolbar glass-card" style={{
        display: 'flex', 
        flexDirection: 'column', 
        padding: '16px', 
        gap: '12px', 
        alignItems: 'center',
        justifyContent: 'space-between',
        flex: '0 0 auto'
      }}>
        <div style={{
          display: 'flex', 
      flexWrap: 'wrap', 
      gap: '12px', 
      alignItems: 'center',
      flex: 1
      }}>
        <div style={{
          position: 'relative', 
      flex: '1 1 300px'
        }}>
          <Search size={18} style={{
            position: 'absolute', 
          left: '12px', 
          top: '50%', 
          transform: 'translateY(-50%)', 
            color: 'var(--text-muted)', 
            pointerEvents: 'none' }} />
            <input
              type="text"
              placeholder="Search parcel by ID or location..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              style={{
                width: '100%',
                padding: '10px 12px 10px 40px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.875rem',
                outline: 'none',
                transition: 'all var(--transition-fast)'
              }}
              onFocus={(e) => e.target.style.borderColor = 'var(--accent-emerald)'}
              onBlur={(e) => e.target.style.borderColor = 'var(--border-color)'}
            />
            {searchTerm && (
              <button
                className="btn btn-ghost"
                onClick={clearSearch}
                style={{ padding: '10px 12px' }}
                aria-label="Clear search"
              >
                <X size={16} />
              </button>
            )}
        </div>

        <div style={{
          display: 'flex', 
      flexWrap: 'wrap', 
      gap: '8px', 
      alignItems: 'center'
        }}>
            {/* Official layer controls */}
            {officialGeoJSON && (
              <div className="glass-card" style={{
                display: 'flex', 
      alignItems: 'center', 
      gap: '8px', 
      padding: '8px 12px', 
      borderColor: 'rgba(34,197,94,0.3)'
            }}>
                <span style={{
                  width: 12, height: 12, 
                  background: '#22c55e', 
                  borderRadius: '50%',
                  display: 'inline-block' 
                }} />
                <span style={{"fontSize": "0.8rem", "fontWeight": 500}}>Official</span>
                <button 
                  className="btn btn-ghost" 
                  onClick={handleClearOfficial}
                  aria-label="Remove official parcels"
                  style={{"padding": "6px"}}
                >
                  <X size={14} />
                </button>
              </div>
            )}


            {/* User layer controls */}
            {userGeoJSON && (
              <div className="glass-card" style={{"display": "flex", "alignItems": "center", "gap": "8px", "padding": "8px 12px", "borderColor": "rgba(6,182,212,0.3)"}}>
                <span style={{
                  width: 12, height: 12, 
                  background: '#06b6d4', 
                  borderRadius: '50%',
                  display: 'inline-block' 
                }} />
                <span style={{"fontSize": "0.8rem", "fontWeight": 500}}>User</span>
                <button 
                  className="btn btn-ghost" 
                  onClick={handleClearUser}
                  aria-label="Remove user parcels"
                  style={{"padding": "6px"}}
                >
                  <X size={14} />
                </button>
              </div>
            )}

            <button 
              className="btn btn-primary" 
              onClick={runComparison} 
              disabled={loading || !officialGeoJSON || !userGeoJSON}
              style={{"marginLeft": "auto"}}
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              {loading ? 'Comparing...' : 'Compare Boundaries'}
            </button>

            <button 
              className="btn btn-ghost" 
              onClick={handleClearAll}
              disabled={!officialGeoJSON && !userGeoJSON}
              aria-label="Clear all layers"
            >
              <Filter size={18} style={{"opacity": 0.5}} />
              <span>Clear All</span>
            </button>
          </div>
        </div>

        {errorMessage && (
          <div className="glass-card" style={{
            background: 'rgba(239,68,68,0.1)', 
            border: '1px solid rgba(239,68,68,0.3)',
            color: '#ef4444',
            padding: '10px 12px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <span>{errorMessage}</span>
            <button className="btn btn-ghost" onClick={() => setErrorMessage('')}><X size={16}/></button>
        </div>
        )}

        {/* Error/Loading states */}
        {loading && (
          <div className="glass-card" style={{
            padding: '16px', 
            textAlign: 'center',
            background: 'rgba(6,182,212,0.1)',
            border: '1px solid rgba(6,182,212,0.3)'
          }}>
            <RefreshCw className="animate-spin" size={24} style={{"marginBottom": "8px", "color": "var(--accent-cyan)"}} />
            <p>Comparing boundaries...</p>
          </div>
        )}

        {/* Parcel search results dropdown */}
        {searchTerm && filteredParcels.length > 0 && !loading && (
          <div className="glass-card" style={{"position": "relative", "zIndex": 10, "maxHeight": "200px", "overflow": "auto"}}>
            <div style={{"padding": "8px 12px", "fontSize": "0.75rem", "fontWeight": 600, "color": "var(--text-muted)", "borderBottom": "1px solid var(--border-color)"}}>
              Results ({filteredParcels.length})
            </div>
            {filteredParcels.slice(0, 10).map((feat) => (
              <button
                key={feat.properties.id}
                onClick={() => flyToParcel(feat)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  textAlign: 'left',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <MapPin size={16} color="var(--accent-emerald)" />
                <div>
                  <div style={{fontWeight: 500}}>{feat.properties.id}</div>
                  <div style={{fontSize: "0.75rem", color: "var(--text-muted)"}}>{feat.properties.location}</div>
                </div>
              </button>
            ))}
          </div>
        )}


        {/* Map Container */}
        <div style={{
          flex: '1 1 auto', 
      position: 'relative', 
      minHeight: 0, 
      display: 'flex', 
      flexDirection: 'column',
          height: 'calc(100vh - 200px)',
          minHeight: '500px'
        }}>
          <MapContainer
            ref={mapRef}
            center={settings.gisMap.defaultCenter}
            zoom={settings.gisMap.defaultZoom}
            zoomControl={false}
            style={{ height: '100%', width: '100%' }}
          >
            <LayersControl position="topright">{Object.entries(getBaseLayerConfig(settings.gisMap.defaultLayer)).map(([name, config]) => <LayersControl.BaseLayer key={name} name={name} checked={name===settings.gisMap.defaultLayer}><TileLayer {...config} /></LayersControl.BaseLayer>)}</LayersControl>

            {/* Official parcels */}
            {officialGeoJSON && (
              <GeoJSON
                data={officialGeoJSON}
                style={styleOfficial}
                onEachFeature={(feature, layer) => {
                  layer.on('click', () => { setSelectedParcel(feature.properties); layer.setStyle(styleHighlight); });
                  layer.on('mouseout', () => layer.setStyle(styleOfficial));
                  layer.bindTooltip(`{feature.properties.id} - {feature.properties.location}`);
                }}
              />
            )}

            {/* User parcels */}
            {userGeoJSON && (
              <GeoJSON
                data={userGeoJSON}
                style={styleUser}
                onEachFeature={(feature, layer) => {
                  layer.on('click', () => setSelectedParcel(feature.properties));
                  layer.bindTooltip(`User: {feature.properties.id || 'parcel'}`);
                }}
              />
            )}

            {/* Comparison layers */}
            {comparisonResult && (
              <>
                {comparisonResult.overlap && (
                  <GeoJSON data={comparisonResult.overlap} style={styleOverlap} />
                )}
                {comparisonResult.onlyOfficial && (
                  <GeoJSON data={comparisonResult.onlyOfficial} style={styleOnlyOfficial} />
                )}
                {comparisonResult.onlyUser && (
                  <GeoJSON data={comparisonResult.onlyUser} style={styleOnlyUser} />
                )}
              </>
            )}

            <ZoomControl position="topright" />
          </MapContainer>

          {/* Legend */}
          <div style={{
            position: 'absolute',
            bottom: 12,
            left: 12,
            background: 'rgba(15,31,24,0.95)',
            padding: '12px 14px',
            borderRadius: 'var(--radius-md)',
            fontSize: '0.75rem',
            color: 'var(--text-primary)',
            zIndex: 200,
            backdropFilter: 'blur(8px)',
            border: '1px solid var(--border-color)',
            boxShadow: 'var(--shadow-soft)',
            minWidth: '180px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span style={{display:'inline-block',width:14,height:14,background:'#22c55e',borderRadius:'2px',marginRight:8,verticalAlign:'middle',boxShadow:'0 0 8px #22c55e'}}></span>
              <span style={{fontWeight:500}}>Official Parcels</span>
            </div>
            {userGeoJSON && <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}><span style={{display:'inline-block',width:14,height:14,background:'#06b6d4',borderRadius:'2px',marginRight:8,verticalAlign:'middle',boxShadow:'0 0 8px #06b6d4'}}></span> User Parcels</div>}
            {comparisonResult && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}><span style={{display:'inline-block',width:14,height:14,background:'#fbbf24',borderRadius:'2px',marginRight:8,verticalAlign:'middle',boxShadow:'0 0 8px #fbbf24'}}></span> Overlap</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}><span style={{display:'inline-block',width:14,height:14,background:'#ef4444',borderRadius:'2px',marginRight:8,verticalAlign:'middle',border:'1px dashed #fff'}}></span> Only Official</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><span style={{display:'inline-block',width:14,height:14,background:'#3b82f6',borderRadius:'2px',marginRight:8,verticalAlign:'middle',border:'1px dashed #fff'}}></span> Only User</div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Selected parcel info panel */}
      {selectedParcel && (
        <div className="glass-card" style={{
          padding: '16px 20px', 
          display: 'flex', 
          flexWrap: 'wrap', 
          gap: 16, 
          alignItems: 'center',
          marginTop: '12px',
          animation: 'slideIn 0.3s ease'
        }}>
          <div style={{ flex: '1 1 300px' }}>
            <strong>{selectedParcel.id}</strong> – {selectedParcel.location}
            <br/><span style={{color:'var(--text-muted)',fontSize:'0.85rem'}}>Status: {selectedParcel.status}</span>
            {selectedParcel.area_ha && <span style={{marginLeft:12,color:'var(--accent-emerald)'}}>Area: {selectedParcel.area_ha} ha</span>}
          </div>
          <button className="btn btn-ghost" onClick={() => setSelectedParcel(null)}><Info size={18}/> Close</button>
        </div>
      )}
    </div>
  );
}
