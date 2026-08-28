import React from 'react';
import { Heart, Clock, MapPin, MessageSquare, Camera } from 'lucide-react';
import './templates.css';

const ModernTemplate = ({ room, messages, mediaItems }) => {
  return (
    <div className="modern-template">
      {/* Modern Header with Overlay */}
      <div className="modern-header" style={{ backgroundImage: room.image_url ? `url(${room.image_url})` : 'none' }}>
        <div className="modern-overlay">
          <h1 className="modern-name">{room.deceased?.name || room.title}</h1>
          {room.deceased?.birth_date && room.deceased?.death_date && (
            <p className="modern-dates">
              {new Date(room.deceased.birth_date).getFullYear()} - {new Date(room.deceased.death_date).getFullYear()}
            </p>
          )}
          <p className="modern-tagline">{room.description || room.visitor_message}</p>
        </div>
      </div>

      {/* Content Grid */}
      <div className="modern-content">
        {/* Timeline Card */}
        <div className="modern-card">
          <div className="modern-card-header">
            <Clock className="card-icon" />
            <h2>생애</h2>
          </div>
          <div className="modern-timeline">
            {room.deceased?.life_events && room.deceased.life_events.length > 0 ? (
              room.deceased.life_events.map((event, index) => (
                <div key={index} className="modern-timeline-item">
                  <div className="timeline-dot"></div>
                  <div className="timeline-content">
                    <span className="timeline-year">{new Date(event.date).getFullYear()}</span>
                    <h4>{event.title}</h4>
                    <p>{event.description}</p>
                  </div>
                </div>
              ))
            ) : (
              <p className="card-placeholder">생애 정보가 등록되지 않았습니다.</p>
            )}
          </div>
        </div>

        {/* Gallery Card */}
        <div className="modern-card modern-gallery-card">
          <div className="modern-card-header">
            <Camera className="card-icon" />
            <h2>추억</h2>
          </div>
          <div className="modern-gallery">
            {mediaItems && mediaItems.length > 0 ? (
              mediaItems.slice(0, 6).map((media, index) => (
                <div key={index} className="modern-gallery-item">
                  {media.media_type === 'image' && (
                    <img src={media.url} alt={media.caption || `추억 ${index + 1}`} />
                  )}
                </div>
              ))
            ) : (
              <p className="card-placeholder">추억의 사진이 등록되지 않았습니다.</p>
            )}
          </div>
        </div>

        {/* Messages Card */}
        <div className="modern-card modern-messages-card">
          <div className="modern-card-header">
            <MessageSquare className="card-icon" />
            <h2>조문</h2>
          </div>
          <div className="modern-messages">
            {messages && messages.length > 0 ? (
              messages.slice(0, 5).map((message, index) => (
                <div key={index} className="modern-message">
                  <div className="message-header">
                    <span className="author">{message.author_name || '익명'}</span>
                    <span className="date">{new Date(message.created_at).toLocaleDateString('ko-KR')}</span>
                  </div>
                  <p className="message-text">{message.content}</p>
                </div>
              ))
            ) : (
              <p className="card-placeholder">조문 메시지가 없습니다.</p>
            )}
          </div>
        </div>

        {/* Funeral Info Card */}
        <div className="modern-card modern-info-card">
          <div className="modern-card-header">
            <MapPin className="card-icon" />
            <h2>장례 정보</h2>
          </div>
          <div className="modern-info">
            {room.deceased?.funeral_location || room.deceased?.funeral_date ? (
              <>
                {room.deceased.funeral_location && (
                  <div className="info-row">
                    <span className="info-label">장소</span>
                    <span className="info-value">{room.deceased.funeral_location}</span>
                  </div>
                )}
                {room.deceased.funeral_date && (
                  <div className="info-row">
                    <span className="info-label">일시</span>
                    <span className="info-value">{new Date(room.deceased.funeral_date).toLocaleString('ko-KR')}</span>
                  </div>
                )}
              </>
            ) : (
              <p className="card-placeholder">장례 정보가 등록되지 않았습니다.</p>
            )}
          </div>
        </div>
      </div>

      {/* Modern Footer */}
      <footer className="modern-footer">
        <Heart className="footer-heart" />
        <p>Forever in our hearts</p>
      </footer>
    </div>
  );
};

export default ModernTemplate;
