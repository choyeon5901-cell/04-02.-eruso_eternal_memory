import React from 'react';
import { Minus, Circle } from 'lucide-react';
import './templates.css';

const MinimalistTemplate = ({ room, messages, mediaItems }) => {
  return (
    <div className="minimalist-template">
      {/* Minimalist Header */}
      <header className="minimalist-header">
        <div className="minimalist-line"></div>
        <div className="minimalist-profile">
          {room.image_url && (
            <div className="minimalist-photo">
              <img src={room.image_url} alt={room.deceased?.name || '추모'} />
            </div>
          )}
          <h1 className="minimalist-name">{room.deceased?.name || room.title}</h1>
          {room.deceased?.birth_date && room.deceased?.death_date && (
            <p className="minimalist-dates">
              {new Date(room.deceased.birth_date).getFullYear()} — {new Date(room.deceased.death_date).getFullYear()}
            </p>
          )}
          {(room.description || room.visitor_message) && (
            <p className="minimalist-quote">"{room.description || room.visitor_message}"</p>
          )}
        </div>
        <div className="minimalist-line"></div>
      </header>

      {/* Minimalist Content */}
      <div className="minimalist-content">
        {/* Timeline Section */}
        <section className="minimalist-section">
          <h2 className="minimalist-title">
            <Minus className="title-icon" />
            Life
          </h2>
          <div className="minimalist-timeline">
            {room.deceased?.life_events && room.deceased.life_events.length > 0 ? (
              room.deceased.life_events.map((event, index) => (
                <div key={index} className="minimalist-event">
                  <div className="event-year">{new Date(event.date).getFullYear()}</div>
                  <div className="event-details">
                    <h4>{event.title}</h4>
                    <p>{event.description}</p>
                  </div>
                </div>
              ))
            ) : (
              <p className="minimalist-empty">No life events recorded</p>
            )}
          </div>
        </section>

        {/* Gallery Section */}
        <section className="minimalist-section">
          <h2 className="minimalist-title">
            <Minus className="title-icon" />
            Memories
          </h2>
          <div className="minimalist-gallery">
            {mediaItems && mediaItems.length > 0 ? (
              mediaItems.map((media, index) => (
                <div key={index} className="minimalist-image">
                  {media.media_type === 'image' && (
                    <>
                      <img src={media.url} alt={media.caption || `Memory ${index + 1}`} />
                      {media.caption && <p className="image-caption">{media.caption}</p>}
                    </>
                  )}
                </div>
              ))
            ) : (
              <p className="minimalist-empty">No memories shared</p>
            )}
          </div>
        </section>

        {/* Messages Section */}
        <section className="minimalist-section">
          <h2 className="minimalist-title">
            <Minus className="title-icon" />
            Thoughts
          </h2>
          <div className="minimalist-messages">
            {messages && messages.length > 0 ? (
              messages.map((message, index) => (
                <div key={index} className="minimalist-message">
                  <Circle className="message-dot" />
                  <div className="message-content">
                    <p className="message-text">{message.content}</p>
                    <div className="message-meta">
                      <span className="author">{message.author_name || 'Anonymous'}</span>
                      <span className="separator">·</span>
                      <span className="date">{new Date(message.created_at).toLocaleDateString('ko-KR')}</span>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <p className="minimalist-empty">No messages yet</p>
            )}
          </div>
        </section>

        {/* Info Section */}
        {(room.deceased?.funeral_location || room.deceased?.funeral_date) && (
          <section className="minimalist-section">
            <h2 className="minimalist-title">
              <Minus className="title-icon" />
              Information
            </h2>
            <div className="minimalist-info">
              {room.deceased.funeral_location && (
                <div className="info-row">
                  <span className="info-label">Location</span>
                  <span className="info-value">{room.deceased.funeral_location}</span>
                </div>
              )}
              {room.deceased.funeral_date && (
                <div className="info-row">
                  <span className="info-label">Date & Time</span>
                  <span className="info-value">{new Date(room.deceased.funeral_date).toLocaleString('ko-KR')}</span>
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Minimalist Footer */}
      <footer className="minimalist-footer">
        <div className="footer-line"></div>
        <p>In Loving Memory</p>
        <div className="footer-line"></div>
      </footer>
    </div>
  );
};

export default MinimalistTemplate;
